package com.isola.mangashelf;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.*;
import android.graphics.Color;
import android.webkit.*;
import android.widget.*;
import android.view.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

public class MainActivity extends Activity {
    static volatile boolean foreground;
    static final Object DATA_LOCK=new Object();
    private WebView dashboard, reader;
    private FrameLayout root;
    private LinearLayout readerLayout;
    private Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService scanExecutor=Executors.newSingleThreadExecutor();
    private BackupStore backups;
    private String exportJson, trackingId, trackingUrl, pendingShare;
    private long started;
    private boolean sawScroll, marked;
    private int generation;
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        backups=new BackupStore(this);
        synchronized(DATA_LOCK){foreground=true;}
        try { FeedJob.schedule(this); } catch (RuntimeException e) { android.util.Log.w("MangaShelf","Background scheduling failed",e); }
        pendingShare=sharedUrl(getIntent());
        if(Build.VERSION.SDK_INT>=35) getWindow().setDecorFitsSystemWindows(false);
        root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(17,19,25));setContentView(root);
        root.setOnApplyWindowInsetsListener((v,insets)->{if(Build.VERSION.SDK_INT>=35){android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars());v.setPadding(i.left,i.top,i.right,i.bottom);}return insets;});
        dashboard=new WebView(this);dashboard.getSettings().setJavaScriptEnabled(true);dashboard.getSettings().setDomStorageEnabled(true);
        dashboard.getSettings().setAllowFileAccess(false);dashboard.getSettings().setAllowContentAccess(false);
        dashboard.addJavascriptInterface(new Bridge(),"Native");dashboard.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onConsoleMessage(ConsoleMessage m){if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR)android.util.Log.e("MangaShelf","Dashboard JS "+m.message()+" at "+m.lineNumber());return true;}
        });
        dashboard.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){super.onPageFinished(v,url);deliverShare();}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();if(!"https".equals(u.getScheme())||!"mangashelf.local".equals(u.getHost()))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                String p=u.getPath();if(p==null||!p.matches("/(index.html|style.css|core.js|app.js)"))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
                try{return new WebResourceResponse(p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":"text/html","UTF-8",getAssets().open(p.substring(1)));}catch(Exception e){return null;}
            }
        });
        root.addView(dashboard,new FrameLayout.LayoutParams(-1,-1));dashboard.loadUrl("https://mangashelf.local/index.html");
        NotificationManager nm=getSystemService(NotificationManager.class);nm.createNotificationChannel(new NotificationChannel("updates","새 회차",NotificationManager.IMPORTANCE_DEFAULT));
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},22);
    }
    private String sharedUrl(Intent i){if(i==null||!Intent.ACTION_SEND.equals(i.getAction()))return null;String t=i.getStringExtra(Intent.EXTRA_TEXT);if(t==null)return null;java.util.regex.Matcher m=java.util.regex.Pattern.compile("https://[^\\s<>]+").matcher(t);return m.find()?m.group():null;}
    private void deliverShare(){if(pendingShare!=null&&dashboard!=null){String url=pendingShare;pendingShare=null;closeReader();dashboard.evaluateJavascript("window.openSharedUrl("+JSONObject.quote(url)+")",null);}}
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);pendingShare=sharedUrl(i);deliverShare();}
    private boolean safe(String s){try{Uri u=Uri.parse(s);return "https".equals(u.getScheme())&&u.getUserInfo()==null&&u.getHost()!=null&&!u.getHost().isEmpty();}catch(Exception e){return false;}}
    private String readLimited(InputStream in,int limit)throws IOException{try(InputStream stream=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[8192];int n;while((n=stream.read(buf))!=-1){if(out.size()+n>limit)throw new IOException("파일 크기 제한 초과");out.write(buf,0,n);}return out.toString("UTF-8");}}
    class Bridge {
        @JavascriptInterface public void dashboardReady(String page){android.util.Log.i("MangaShelf","Dashboard ready: "+page);}
        @JavascriptInterface public String load(){return getSharedPreferences("data",0).getString("shelf","");}
        @JavascriptInterface public void save(String s){synchronized(DATA_LOCK){if(s.length()<10_000_000){getSharedPreferences("data",0).edit().putString("shelf",s).apply();try{backups.save(s,false);}catch(Exception e){android.util.Log.w("MangaShelf","Automatic backup failed",e);}}}runOnUiThread(()->{try{FeedJob.schedule(MainActivity.this);}catch(RuntimeException e){android.util.Log.w("MangaShelf","Scheduling failed",e);}});}
        @JavascriptInterface public void scanWorkAsync(String token,String raw){try{scanExecutor.execute(()->{String result;try{result=FeedJob.scanAll(new JSONObject(raw)).toString();}catch(Exception e){JSONObject error=new JSONObject();try{error.put("error",e.getMessage()==null?"확인 실패":e.getMessage());}catch(Exception ignored){}result=error.toString();}final String json=result;runOnUiThread(()->{if(!isDestroyed()&&dashboard!=null)dashboard.evaluateJavascript("window.scanResult("+JSONObject.quote(token)+","+JSONObject.quote(json)+")",null);});});}catch(RejectedExecutionException ignored){}}
        @JavascriptInterface public boolean backupNow(String json){try{backups.save(json,true);return true;}catch(Exception e){return false;}}
        @JavascriptInterface public String backupList(){try{return backups.list().toString();}catch(Exception e){return "[]";}}
        @JavascriptInterface public String readBackup(String id){try{return backups.read(id);}catch(Exception e){return "";}}
        @JavascriptInterface public String fetchFeed(String s){JSONObject result=new JSONObject();HttpURLConnection c=null;try{
            if(!safe(s))throw new IOException("HTTPS 주소가 필요합니다.");URL url=new URL(s);
            for(int n=0;n<5;n++){c=(HttpURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setRequestProperty("Accept","application/rss+xml, application/atom+xml, application/xml, text/xml");int code=c.getResponseCode();if(code>=300&&code<400){String loc=c.getHeaderField("Location");c.disconnect();if(loc==null)throw new IOException("잘못된 리디렉션");url=new URL(url,loc);if(!safe(url.toString()))throw new IOException("HTTPS 리디렉션이 필요합니다.");continue;}if(code!=200)throw new IOException("HTTP "+code);result.put("text",readLimited(c.getInputStream(),2_000_000));return result.toString();}throw new IOException("리디렉션 한도 초과");
        }catch(Exception e){try{result.put("error",e.getMessage()==null?"연결 실패":e.getMessage());}catch(Exception ignored){}return result.toString();}finally{if(c!=null)c.disconnect();}}
        @JavascriptInterface public void openExternal(String url){if(safe(url))runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception ignored){}});}
        @JavascriptInterface public void openReader(String url,String id,String episode){runOnUiThread(()->showReader(url,id,episode));}
        @JavascriptInterface public void notifyNew(int count){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;Notification n=new Notification.Builder(MainActivity.this,"updates").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("MangaShelf").setContentText("새로운 회차 "+count+"개를 확인했습니다.").setAutoCancel(true).build();getSystemService(NotificationManager.class).notify(1,n);});}
        @JavascriptInterface public void exportData(String s){runOnUiThread(()->{exportJson=s;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"MangaShelf-backup.json");startActivityForResult(i,41);});}
        @JavascriptInterface public void importData(){runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");startActivityForResult(i,42);});}
    }
    private void showReader(String url,String id,String episode){
        if(!safe(url)){Toast.makeText(this,"HTTPS 사이트만 열 수 있습니다.",Toast.LENGTH_SHORT).show();return;}
        closeReader();trackingId=id;trackingUrl=episode;started=System.currentTimeMillis();marked=false;sawScroll=false;int current=++generation;
        reader=new WebView(this);reader.getSettings().setJavaScriptEnabled(true);reader.getSettings().setDomStorageEnabled(true);reader.getSettings().setAllowFileAccess(false);reader.getSettings().setAllowContentAccess(false);reader.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);reader.setWebChromeClient(new WebChromeClient());
        reader.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !"https".equals(r.getUrl().getScheme());}});
        readerLayout=new LinearLayout(this);readerLayout.setOrientation(LinearLayout.VERTICAL);readerLayout.setBackgroundColor(Color.rgb(17,19,25));
        LinearLayout toolbar=new LinearLayout(this);toolbar.setOrientation(LinearLayout.HORIZONTAL);
        Button back=new Button(this);back.setText("닫기");back.setOnClickListener(v->closeReader());toolbar.addView(back);
        Button collect=new Button(this);collect.setText("회차 가져오기");collect.setOnClickListener(v->captureLinks());toolbar.addView(collect,new LinearLayout.LayoutParams(0,-2,1));
        Button read=new Button(this);read.setText("읽음");read.setOnClickListener(v->{String currentUrl=reader.getUrl();if(currentUrl!=null)dashboard.evaluateJavascript("window.manualReadUrl("+JSONObject.quote(trackingId)+","+JSONObject.quote(currentUrl)+")",null);});toolbar.addView(read);
        readerLayout.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));readerLayout.addView(reader,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(readerLayout,new FrameLayout.LayoutParams(-1,-1));dashboard.setVisibility(View.GONE);reader.loadUrl(url);
        handler.postDelayed(new Runnable(){public void run(){if(reader==null||current!=generation)return;if(!marked&&trackingUrl!=null&&!trackingUrl.isEmpty()&&trackingUrl.equals(reader.getUrl())){reader.evaluateJavascript("(function(){return [window.scrollY,window.innerHeight,document.documentElement.scrollHeight]})()",value->{if(reader==null||current!=generation)return;try{JSONArray a=new JSONArray(value);double y=a.getDouble(0),h=a.getDouble(1),total=a.getDouble(2);if(y>200)sawScroll=true;if(sawScroll&&System.currentTimeMillis()-started>=15000&&y+h>=total-80){marked=true;dashboard.evaluateJavascript("window.autoRead("+JSONObject.quote(trackingId)+","+JSONObject.quote(trackingUrl)+")",null);Toast.makeText(MainActivity.this,"읽음 기록 완료",Toast.LENGTH_SHORT).show();}}catch(Exception ignored){}});}handler.postDelayed(this,1500);}},1500);
    }
    private void captureLinks(){if(reader==null)return;String current=reader.getUrl();if(!safe(current))return;String work=trackingId;
        reader.evaluateJavascript("JSON.stringify(Array.from(document.querySelectorAll('a[href]')).slice(0,800).map(a=>({url:a.href,title:(a.innerText||a.getAttribute('aria-label')||a.title||'').trim().slice(0,200)})))",raw->{try{String list=new JSONArray("["+raw+"]").getString(0);dashboard.evaluateJavascript("window.discoverLinks("+JSONObject.quote(work)+","+JSONObject.quote(current)+","+JSONObject.quote(list)+")",null);}catch(Exception e){Toast.makeText(this,"링크 확인 실패",Toast.LENGTH_SHORT).show();}});
    }
    private void closeReader(){generation++;if(reader!=null){root.removeView(readerLayout);readerLayout=null;reader.destroy();reader=null;dashboard.setVisibility(View.VISIBLE);}}
    @Override protected void onResume(){super.onResume();synchronized(DATA_LOCK){foreground=true;}if(dashboard!=null)dashboard.evaluateJavascript("if(window.reloadShelf)window.reloadShelf()",null);}
    @Override protected void onPause(){super.onPause();synchronized(DATA_LOCK){foreground=false;}}
    @Override public void onBackPressed(){if(reader!=null){closeReader();return;}super.onBackPressed();}
    @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;try{if(req==41){try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new IOException();out.write(exportJson.getBytes(StandardCharsets.UTF_8));}}else if(req==42){String text=readLimited(getContentResolver().openInputStream(data.getData()),10_000_000);dashboard.evaluateJavascript("window.importShelf("+JSONObject.quote(text)+")",null);}}catch(Exception e){Toast.makeText(this,"파일 처리 실패",Toast.LENGTH_SHORT).show();}}
    @Override protected void onDestroy(){handler.removeCallbacksAndMessages(null);scanExecutor.shutdownNow();closeReader();if(dashboard!=null)dashboard.destroy();super.onDestroy();}
}
