package com.daybloom.mobile;

import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.time.*;
import java.util.*;
import org.json.*;

public final class Today extends AppWidgetProvider {
    private static final String DUE="com.daybloom.mobile.DUE";

    static PendingIntent open(Context context,String action) {
        return PendingIntent.getActivity(context,0,new Intent(context,MainActivity.class).setAction(action),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override public void onReceive(Context context, Intent intent) {
        Daybloom app = (Daybloom)context.getApplicationContext();
        PendingResult result = goAsync();
        app.disk.execute(()->{
            try {
                refresh(app, new JSONObject(Daybloom.read(app.file("workspace.json"))), DUE.equals(intent.getAction()));
            } catch (Exception ignored) { /* Wait for a valid workspace. */ }
            finally { result.finish(); }
        });
    }

    static boolean enabled(Context c) {
        return c.getSharedPreferences("reminders",0).getBoolean("on",false)
            && c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    static void refresh(Daybloom app, JSONObject doc, boolean alarm) {
        SharedPreferences prefs=app.getSharedPreferences("reminders",0);
        long now=System.currentTimeMillis();
        String today=LocalDate.now().toString();
        ZoneId zone=ZoneId.systemDefault();
        long next=LocalDate.now().plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        long since=prefs.getLong("checked", now);
        boolean enabled=enabled(app);
        NotificationManager notifications=app.getSystemService(NotificationManager.class);
        if(enabled) notifications.createNotificationChannel(new NotificationChannel("tasks","Scheduled tasks",NotificationManager.IMPORTANCE_DEFAULT));
        int open=0;
        List<String> lines = new ArrayList<>();
        JSONArray tasks=doc.optJSONArray("tasks");
        if(tasks==null) return;
        for(int i=0;i<tasks.length();i++) {
            JSONObject t=tasks.optJSONObject(i);
            if(t==null || "done".equals(t.optString("status"))) continue;
            String date=t.optString("date"), time=t.optString("time"), title=t.optString("title");
            if(date.isEmpty()) continue;
            if(date.compareTo(today)<=0) {
                open++;
                if(lines.size()<3) lines.add("○  "+(time.isEmpty()?"":time+"  ")+title.replace('\n',' '));
            }
            if(!enabled || time.isEmpty() || t.optBoolean("sample")) continue;
            try {
                long due=LocalDateTime.parse(date+"T"+time).atZone(zone).toInstant().toEpochMilli();
                if(due>now) next=Math.min(next,due);
                else if(due>since && now-due<3600000L) {
                    String id=t.optString("id");
                    notifications.notify(id,1,new Notification.Builder(app,"tasks")
                        .setContentTitle(title).setContentText("Daybloom · "+time)
                        .setSmallIcon(R.drawable.ic_task).setAutoCancel(true)
                        .setVisibility(Notification.VISIBILITY_PRIVATE)
                        .setContentIntent(open(app,"task:"+id)).build());
                }
            } catch (DateTimeException ignored) {}
        }
        prefs.edit().putLong("checked",now).apply();
        AlarmManager alarms=app.getSystemService(AlarmManager.class);
        PendingIntent trigger=PendingIntent.getBroadcast(app,0,new Intent(app,Today.class).setAction(DUE),PendingIntent.FLAG_IMMUTABLE);
        if(enabled) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,trigger);
        else alarms.cancel(trigger);
        AppWidgetManager widgets=AppWidgetManager.getInstance(app);
        ComponentName name=new ComponentName(app,Today.class);
        if(widgets.getAppWidgetIds(name).length==0) return;
        RemoteViews v=new RemoteViews(app.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.count,"Today · "+open);
        v.setTextViewText(R.id.goal, doc.optJSONObject("goals").optString(today,"Your daily goal"));
        v.setTextViewText(R.id.tasks,open==0?"Your day is clear":String.join("\n",lines));
        v.setOnClickPendingIntent(R.id.today,open(app,"today"));
        v.setOnClickPendingIntent(R.id.add,open(app,"add"));
        v.setOnClickPendingIntent(R.id.pip,open(app,"pip"));
        widgets.updateAppWidget(name,v);
    }
}
