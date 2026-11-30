package io.ionic.starter;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DorigaNewsWidget extends AppWidgetProvider {

    public static final String ACTION_REFRESH_WIDGET = "io.ionic.starter.ACTION_REFRESH_WIDGET";
    private static final String PREFS_NAME = "DorigaWidgetPrefs";
    private static final String KEY_CACHED_NEWS = "cached_noticias_json";
    private static final String API_ENDPOINT = "https://api-doriga.onrender.com/api/noticias?limit=4";

    private static final ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        // 1. Pintar primero desde caché local (Stateless inmediato)
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String cachedJson = prefs.getString(KEY_CACHED_NEWS, null);

        for (int appWidgetId : appWidgetIds) {
            updateWidgetViews(context, appWidgetManager, appWidgetId, cachedJson);
        }

        // 2. Sincronizar últimos titulares desde la API en segundo plano
        fetchLatestNewsAndUpdate(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH_WIDGET.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName widget = new ComponentName(context, DorigaNewsWidget.class);
            int[] ids = manager.getAppWidgetIds(widget);
            fetchLatestNewsAndUpdate(context, manager, ids);
        }
    }

    private static void fetchLatestNewsAndUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        executor.execute(() -> {
            try {
                URL url = new URL(API_ENDPOINT);
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(10000);

                int status = conn.getResponseCode();
                if (status == 200) {
                    BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder response = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {
                        response.append(line);
                    }
                    reader.close();

                    String jsonResult = response.toString();

                    // Guardar en caché local para lectura offline / stateless
                    SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    prefs.edit().putString(KEY_CACHED_NEWS, jsonResult).apply();

                    for (int appWidgetId : appWidgetIds) {
                        updateWidgetViews(context, appWidgetManager, appWidgetId, jsonResult);
                    }
                }
                conn.disconnect();
            } catch (Exception e) {
                e.printStackTrace();
            }
        });
    }

    private static void updateWidgetViews(Context context, AppWidgetManager appWidgetManager, int appWidgetId, String jsonStr) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.doriga_news_widget);

        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;

        // Botón Actualizar en la cabecera del widget
        Intent refreshIntent = new Intent(context, DorigaNewsWidget.class);
        refreshIntent.setAction(ACTION_REFRESH_WIDGET);
        PendingIntent refreshPendingIntent = PendingIntent.getBroadcast(
                context, 999, refreshIntent, pendingFlags
        );
        views.setOnClickPendingIntent(R.id.btn_refresh_widget, refreshPendingIntent);

        // Contenedores para los elementos de noticia
        int[] itemContainers = {R.id.news_item_1, R.id.news_item_2, R.id.news_item_3, R.id.news_item_4};
        int[] catViews = {R.id.news_cat_1, R.id.news_cat_2, R.id.news_cat_3, R.id.news_cat_4};
        int[] titleViews = {R.id.news_title_1, R.id.news_title_2, R.id.news_title_3, R.id.news_title_4};

        try {
            if (jsonStr != null) {
                JSONArray array = new JSONArray(jsonStr);

                for (int i = 0; i < 4; i++) {
                    if (i < array.length()) {
                        JSONObject noticia = array.getJSONObject(i);
                        int noticiaId = noticia.optInt("id", -1);
                        String titulo = noticia.optString("titulo", "Sin título");
                        String categoria = noticia.optString("categoria", "General");

                        views.setTextViewText(catViews[i], categoria);
                        views.setTextViewText(titleViews[i], titulo);

                        // Intent directo hacia MainActivity con el ID de la noticia
                        Intent openIntent = new Intent(context, MainActivity.class);
                        openIntent.setAction("io.ionic.starter.OPEN_NOTICIA_" + noticiaId);
                        openIntent.putExtra("noticia_id", String.valueOf(noticiaId));
                        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

                        PendingIntent openPendingIntent = PendingIntent.getActivity(
                                context, 100 + i, openIntent, pendingFlags
                        );
                        views.setOnClickPendingIntent(itemContainers[i], openPendingIntent);
                    }
                }
            } else {
                // Si aún no hay datos, tocar el widget abre la app normal
                Intent defaultIntent = new Intent(context, MainActivity.class);
                PendingIntent defaultPending = PendingIntent.getActivity(context, 0, defaultIntent, pendingFlags);
                views.setOnClickPendingIntent(R.id.widget_root, defaultPending);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}