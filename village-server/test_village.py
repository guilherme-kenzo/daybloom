import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

import numpy as np

from director import CAST, CRAFTS, Director, describe, complete
from memory import Store, DIM, pack
from server import Village


def scene(turn=0):
    return {
        "day": 2,
        "minute": 1090,
        "turn": turn,
        "weather": "Rain",
        "season": "Spring",
        "story": "A fresh start",
        "goals": ["Tend the seedlings"],
        "table": [],
        "places": {name: "Jetty" for name in CAST},
        "choices": [
            {"action": "water", "label": "Water the seeds", "place": "Starling Farm"}
        ],
    }


def vectors(texts):
    data = np.zeros((len(texts), DIM), np.float32)
    for row, text in zip(data, texts):
        row[int("trout" in text)] = 1
    return data


def answer(name, args):
    return {
        "choices": [
            {
                "message": {
                    "tool_calls": [
                        {
                            "type": "function",
                            "function": {"name": name, "arguments": json.dumps(args)},
                        }
                    ]
                }
            }
        ],
        "usage": {"cost": 0.001},
    }


def model(key, messages, tools):
    name = tools[0]["function"]["name"]
    args = {"line": "How is the river?" if name == "send_letter" else "A trout leapt."}
    if name == "send_letter":
        args["to"] = tools[0]["function"]["parameters"]["properties"]["to"]["enum"][0]
    return answer(name, args)


class VillageTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "test.sqlite"
        self.embed = Mock(side_effect=vectors)
        self.db = Store(self.path, self.embed)
        self.ask = Mock(side_effect=model)
        self.d = Director(self.db, "secret", ask=self.ask)
        self.v = Village(self.d)

    def confirm(self, p):
        receipt = {"id": p["id"], "turn": p["turn"], "outcome": "Supper was warm."}
        self.db.confirm(1, receipt, describe, complete)

    def test_speech_is_private_and_retrieved_before_each_call(self):
        p = self.d.plan(1, scene())
        self.assertEqual([b["actor"] for b in p["beats"]], ["Pip", "Bea", "Maple"])
        self.assertEqual(self.embed.call_count, 3)
        self.assertIn("How is the river?", self.embed.call_args.args[0][0])
        for call in self.ask.call_args_list:
            self.assertIn("Spring night", call.args[1][1]["content"])
            self.assertIn("Jetty", call.args[1][1]["content"])
        self.assertEqual(self.db.history(1, "", 100)[0], [])
        self.confirm(p)
        self.confirm(p)
        self.assertEqual(len(self.db.history(1, "", 100)[0]), 3)
        next_plan = self.d.plan(1, scene(1))
        self.assertIn("How is the river?", next_plan["beats"][1]["recalled"][0])
        self.assertIn("How is the river?", self.ask.call_args.args[1][1]["content"])
        self.assertNotIn("How is the river?", next_plan["beats"][0]["recalled"][0])
        self.assertEqual(self.db.recall(2, "Pip", "trout", 2), [])
        self.assertEqual(self.db.recall(1, "Pip", "trout", 0), [])
        self.assertEqual(self.db.usage(), (5, 0.005))

    def test_restart_idempotency_and_retry_after_a_partial_scene(self):
        def fail_once(*args):
            if self.ask.call_count == 2:
                raise TimeoutError
            return model(*args)

        self.ask.side_effect = fail_once
        with self.assertRaises(TimeoutError):
            self.d.plan(1, scene())
        d = Director(Store(self.path, self.embed), "secret", ask=self.ask)
        p = d.plan(1, scene())
        self.assertEqual(p, d.plan(1, scene()))
        self.assertEqual(self.ask.call_count, 4)
        self.assertEqual(self.db.history(1, "", 10)[0], [])
        self.confirm(p)
        self.assertEqual(self.db.history(1, "Bea", 10)[0][0]["beat"]["to"], "Maple")

    def test_all_nine_souls_and_meetings(self):
        for t, friend in enumerate(CRAFTS):
            s = scene(t)
            s["choices"][0].update(contact=friend, clue="Two letters in my bag.")
            p = self.d.plan(1, s)
            self.assertEqual(p["beats"][1]["actor"], friend)
            self.assertEqual(p["beats"][1]["to"], "Pip")
            self.assertIn("# " + friend, self.ask.call_args.args[1][0]["content"])
            self.assertIn("Two letters", self.ask.call_args.args[1][1]["content"])
            self.confirm(p)

    def test_semantic_match_can_outrank_intervening_days(self):
        with self.db.open() as db, db:
            for n in range(1050):
                text = "trout" if n == 0 else "buns"
                db.execute(
                    "INSERT INTO memories(farm,turn,actor,text,vector) VALUES (1,?,?,?,?)",
                    (n, "Ollie", text, pack(vectors([text])[0])),
                )
        self.assertIn("trout", self.db.recall(1, "Ollie", "trout", 1100))
        self.assertNotIn("trout", self.db.recall(1, "Kit", "trout", 1100))

    def test_unavailable_embedding_never_skips_to_model(self):
        self.embed.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            self.d.plan(1, scene())
        self.ask.assert_not_called()

    def test_confirm_rolls_back_on_embed_failure(self):
        p = self.d.plan(1, scene())
        self.embed.side_effect = TimeoutError
        with self.assertRaises(TimeoutError):
            self.confirm(p)
        self.assertEqual(self.db.history(1, "", 100)[0], [])
        self.embed.side_effect = vectors
        self.confirm(p)
        self.assertEqual(len(self.db.history(1, "", 100)[0]), 3)

    def test_rejects_unknown_tools_bad_arguments_and_private_fields(self):
        for i, result in enumerate(
            [
                answer("edit_task", {"line": "ok"}),
                answer("water", {"line": "hi", "gold": 99}),
            ]
        ):
            self.ask.side_effect = None
            self.ask.return_value = result
            with self.assertRaises(ValueError):
                self.d.plan(1, scene(i))
        with self.assertRaises(ValueError):
            self.d.plan(1, dict(scene(), tasks=[]))
        self.assertEqual(self.db.history(1, "", 100)[0], [])

    def test_budget_busy_and_cap_survive_restart(self):
        self.d.limit = 1
        req = {"farm": 1, "op": "plan", "scene": scene()}
        with self.v.lock:
            self.assertEqual(self.v.request(req)["state"], "thinking")
        self.assertEqual(self.v.request(req)["state"], "limit")
        other = Village(Director(Store(self.path, self.embed), "secret", 1, self.ask))
        self.assertEqual(other.request(req)["state"], "limit")
        self.assertEqual(self.ask.call_count, 1)

    def test_missing_tool_response_retrieves_again_for_only_that_actor(self):
        def once(*args):
            if self.ask.call_count == 3:
                return {"choices": [{"message": {"content": "reply without tool"}}]}
            return model(*args)

        self.ask.side_effect = once
        p = self.d.plan(1, scene())
        self.assertEqual(self.ask.call_count, 4)
        self.assertEqual(self.embed.call_count, 4)
        self.assertEqual(p["beats"][-1]["actor"], "Maple")
        self.assertEqual(len(p["beats"]), 3)

    def test_online_backup_contains_only_confirmed_memories(self):
        from backup import snapshot

        self.path = Path(self.path.parent) / "village.sqlite"
        self.db = Store(self.path, self.embed)
        self.d.db = self.db
        p = self.d.plan(1, scene())
        snapshot(self.path.parent)
        self.confirm(p)
        snapshot(self.path.parent)
        previous = Store(self.path.with_name("previous.sqlite"), self.embed)
        latest = Store(self.path.with_name("latest.sqlite"), self.embed)
        self.assertEqual(len(previous.history(1, "", 100)[0]), 0)
        self.assertEqual(len(latest.history(1, "", 100)[0]), 3)
