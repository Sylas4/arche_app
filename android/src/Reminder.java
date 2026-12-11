package app.arche.tracker;

import android.app.*;
import android.content.*;
import java.time.*;
import java.time.temporal.TemporalAdjusters;

public class Reminder extends BroadcastReceiver {
    static void schedule(Context c) {
        SharedPreferences p=c.getSharedPreferences("alerts",0);
        AlarmManager alarms=c.getSystemService(AlarmManager.class);
        PendingIntent alarm=PendingIntent.getBroadcast(c,1,new Intent(c,Reminder.class).setAction("app.arche.ALERT"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        alarms.cancel(alarm);
        String cadence=p.getString("cadence","off");
        if(cadence.equals("off")) return;
        ZonedDateTime now=ZonedDateTime.now();
        LocalDate date=now.toLocalDate();
        if(cadence.equals("weekly")) date=date.with(TemporalAdjusters.nextOrSame(DayOfWeek.of(p.getInt("weekday",6)+1)));
        ZonedDateTime next=date.atTime(LocalTime.parse(p.getString("time","20:00"))).atZone(now.getZone());
        if(!next.isAfter(now)) next=next.plusDays(cadence.equals("weekly") ? 7 : 1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.toInstant().toEpochMilli(),alarm);
    }
    @Override public void onReceive(Context c,Intent intent) {
        SharedPreferences p=c.getSharedPreferences("alerts",0);
        String cadence=p.getString("cadence","off");
        LocalDate today=LocalDate.now();
        LocalDate start=cadence.equals("weekly") ? today.with(DayOfWeek.MONDAY) : today;
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        if("app.arche.ALERT".equals(intent.getAction()) && !cadence.equals("off") && p.getString("logged","").compareTo(start.toString())<0 && nm.areNotificationsEnabled()) {
            nm.createNotificationChannel(new NotificationChannel("logging","Logging reminders",NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,Main.class),PendingIntent.FLAG_IMMUTABLE);
            nm.notify(1,new Notification.Builder(c,"logging").setSmallIcon(c.getApplicationInfo().icon).setContentTitle("Arche").setContentText("Ready to log your units?").setContentIntent(open).setAutoCancel(true).build());
        }
        schedule(c);
    }
}
