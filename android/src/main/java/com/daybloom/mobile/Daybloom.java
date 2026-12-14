package com.daybloom.mobile;

import android.app.Application;
import android.util.AtomicFile;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class Daybloom extends Application {
    // Workspace, recovery copies, widget reads and chat changes are strictly ordered.
    final ExecutorService disk = Executors.newSingleThreadExecutor();
    final ExecutorService network = Executors.newFixedThreadPool(4);
    Connection connection;

    @Override public void onCreate() {
        super.onCreate();
        connection = new Connection(this);
    }

    File file(String name) { return new File(getFilesDir(), name); }

    static String read(File f) throws IOException {
        return new String(new AtomicFile(f).readFully(), UTF_8);
    }

    static void write(File f, String data) throws IOException {
        AtomicFile file = new AtomicFile(f);
        FileOutputStream out = file.startWrite();
        try {
            out.write(data.getBytes(UTF_8));
            out.getFD().sync();
            file.finishWrite(out);
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
    }

    private void backup(String kind, String raw) throws IOException {
        File dir = file("recovery");
        write(new File(dir,kind+"-"+System.currentTimeMillis()+".json"),raw);
        File[] files = dir.listFiles((d,n) -> n.startsWith(kind) && n.endsWith(".json"));
        if (files == null) return;
        Arrays.sort(files, Collections.reverseOrder());
        for (int i=20; i<files.length; i++) files[i].delete();
    }

    Object local(String method, JSONObject args) throws Exception {
        File data = file("workspace.json");
        switch (method) {
            case "load":
                if (!data.exists() && !file("workspace.json.bak").exists()) return null;
                return read(data);
            case "save": {
                String raw = args.getString("data");
                JSONObject doc = new JSONObject(raw);
                if (!args.isNull("backup")) backup(args.optBoolean("conflict")?"conflict":"merge",args.getString("backup"));
                if (data.exists()) {
                    String previous = read(data);
                    if (!previous.equals(raw)) write(file("recovery/previous.json"),previous);
                }
                write(data,raw);
                Today.refresh(this, doc, false);
                return null;
            }
            case "pip_chat_index": {
                File[] files = file("chats").listFiles((dir,name)->name.endsWith(".json"));
                List<JSONObject> chats = new ArrayList<>();
                if (files != null) for (File f:files) {
                    JSONObject chat = new JSONObject(read(f));
                    chats.add(new JSONObject(chat,new String[]{"id","title","updated"}));
                }
                chats.sort(Comparator.comparingLong((JSONObject c)->c.optLong("updated")).reversed());
                return new JSONArray(chats);
            }
            case "pip_chat_read":
            case "pip_chat_save":
            case "pip_chat_delete": {
                String id = UUID.fromString(args.getString("id")).toString();
                File chat = file("chats/"+id+".json");
                if (method.equals("pip_chat_read")) return read(chat);
                if (method.equals("pip_chat_save")) {
                    String raw = args.getString("raw");
                    if (!id.equals(new JSONObject(raw).getString("id"))) throw new IOException("Invalid chat.");
                    write(chat,raw);
                } else if (chat.exists() && !chat.delete()) throw new IOException("Cannot delete chat.");
                return null;
            }
            default: throw new IOException("Unknown action.");
        }
    }
}
