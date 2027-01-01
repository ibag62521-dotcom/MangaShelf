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
    private final ExecutorService infoExecutor=Executors.newFixedThreadPool(2);
    private BackupStore backups;
    private String restoreUrl;
    private int restoreY, restoreAttempts;
    private boolean restoring;
    private String activeUrl="";
    private int lastSent=-1;
    private void callback(String name,String token,String value) {
        runOnUiThread(()->{if(dashboard!=null&&!isDestroyed())dashboard.evaluateJavascript("window."+name+"("+JSONObject.quote(token)+","+JSONObject.quote(value)+")",null);});
    }
    private String exportJson, trackingId, trackingUrl, pendingShare;
    private PocketScan scan;
    private String progressScript, pocketScript, catalogScript;
    private Button readButton;
    private boolean checking;
    private boolean sawScroll, marked;
    private int generation;
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        backups=new BackupStore(this);
        try{
            progressScript=readLimited(getAssets().open("progress.js"),64000);
            catalogScript=readLimited(getAssets().open("catalog.js"),64000);
            pocketScript=readLimited(getAssets().open("pocket.js"),64000);
        }catch(IOException e){throw new IllegalStateException(e);}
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
                Uri u=r.getUrl();
                if("https".equals(u.getScheme())&&!"mangashelf.local".equals(u.getHost())&&!r.isForMainFrame()&&r.getRequestHeaders().getOrDefault("Accept","").contains("image/"))return null;
                if(!"https".equals(u.getScheme())||!"mangashelf.local".equals(u.getHost()))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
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
        @JavascriptInterface public boolean save(String s){
            if(s.getBytes(StandardCharsets.UTF_8).length>10_000_000)return false;
            synchronized(DATA_LOCK){
                if(!getSharedPreferences("data",0).edit().putString("shelf",s).commit())return false;
            }
            try{infoExecutor.execute(()->{
                try{backups.save(s,false);}catch(Exception e){android.util.Log.w("MangaShelf","Backup failed");}
                try{FeedJob.schedule(MainActivity.this);}catch(RuntimeException e){android.util.Log.w("MangaShelf","Scheduling failed");}
            });}catch(RejectedExecutionException ignored){}
            return true;
        }
        @JavascriptInterface public void lookup(String token,String url){
            if(!safe(url))return;
            infoExecutor.execute(()->{
                JSONObject result=new JSONObject();
                try{String[] info=SiteScanner.metadata(FeedJob.fetch(url),url);result.put("name",info[0]).put("cover",info[1]);}
                catch(Exception ignored){}
                callback("metadataDone",token,result.toString());
            });
        }
        @JavascriptInterface public void checkRelease(){
            infoExecutor.execute(()->{
                String result="error";
                try{
                    JSONObject entry=new JSONObject(FeedJob.fetch("https://raw.githubusercontent.com/ibag62521-dotcom/MangaShelf/main/dist/version.json"));
                    String tag=entry.getString("version");
                    if(tag.matches("[0-9]+[.][0-9]+[.][0-9]+"))result=tag;
                }catch(Exception ignored){}
                callback("releaseDone","",result);
            });
        }
        @JavascriptInterface public void feedback(String msg){runOnUiThread(()->{if(reader!=null)Toast.makeText(MainActivity.this,msg,Toast.LENGTH_SHORT).show();});}
        @JavascriptInterface public void scanPocket(String token,String url){
            runOnUiThread(()->{
                if(isDestroyed())return;
                if(scan!=null)scan.cancel();
                try{scan=new PocketScan(root,url,url.startsWith("https://pocket.shonenmagazine.com/")?pocketScript:catalogScript,value->callback("scanResult",token,value));}
                catch(Exception e){callback("scanResult",token,"{\"error\":\"연재처 주소 확인 필요\"}");}
            });
        }
        @JavascriptInterface public void scanWorkAsync(String token,String raw){try{scanExecutor.execute(()->{String result;try{result=FeedJob.scanAll(new JSONObject(raw)).toString();}catch(Exception e){JSONObject error=new JSONObject();try{error.put("error",e.getMessage()==null?"확인 실패":e.getMessage());}catch(Exception ignored){}result=error.toString();}final String json=result;runOnUiThread(()->{if(!isDestroyed()&&dashboard!=null)dashboard.evaluateJavascript("window.scanResult("+JSONObject.quote(token)+","+JSONObject.quote(json)+")",null);});});}catch(RejectedExecutionException ignored){}}
        @JavascriptInterface public boolean backupNow(String json){try{backups.save(json,true);return true;}catch(Exception e){return false;}}
        @JavascriptInterface public String backupList(){try{return backups.list().toString();}catch(Exception e){return "[]";}}
        @JavascriptInterface public String readBackup(String id){try{return backups.read(id);}catch(Exception e){return "";}}
        @JavascriptInterface public void openExternal(String url){if(safe(url))runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}catch(Exception ignored){}});}
        @JavascriptInterface public void openReader(String url,String id,String episode,int offset){runOnUiThread(()->{showReader(url,id,episode);restoreUrl=url;restoreY=Math.max(0,offset);restoreAttempts=0;restoring=restoreY>0;});}
        @JavascriptInterface public void notifyNew(int count){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;Notification n=new Notification.Builder(MainActivity.this,"updates").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("MangaShelf").setContentText("새로운 회차 "+count+"개를 확인했습니다.").setAutoCancel(true).build();getSystemService(NotificationManager.class).notify(1,n);});}
        @JavascriptInterface public void exportData(String s){runOnUiThread(()->{exportJson=s;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"MangaShelf-backup.json");startActivityForResult(i,41);});}
        @JavascriptInterface public void importData(){runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");startActivityForResult(i,42);});}
    }
    private void showReader(String url,String id,String episode){
        if(!safe(url)){Toast.makeText(this,"HTTPS 사이트만 열 수 있습니다.",Toast.LENGTH_SHORT).show();return;}
        closeReader();lastSent=-1;activeUrl=url;trackingId=id;trackingUrl=episode;checking=false;marked=false;sawScroll=false;int current=++generation;
        reader=new WebView(this);reader.getSettings().setJavaScriptEnabled(true);reader.getSettings().setDomStorageEnabled(true);reader.getSettings().setAllowFileAccess(false);reader.getSettings().setAllowContentAccess(false);reader.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);reader.setWebChromeClient(new WebChromeClient(){
            @Override public void onReceivedTitle(WebView v,String title){
                String currentUrl=v.getUrl();
                if(reader==v&&currentUrl!=null&&currentUrl.startsWith("https://ynjn.jp/")&&!marked)showState(v,currentUrl);
            }
        });
        reader.setOnTouchListener((view,event)->{
            if(event.getActionMasked()==MotionEvent.ACTION_UP){
                sawScroll=true;
                view.postDelayed(()->{if(view==reader)probe();},230);
            }
            return false;
        });
        reader.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String page){
                if(reader==v){
                    showState(v,page);
                    if(page.startsWith("https://ynjn.jp/allEpisodeList/")&&page.contains("#shelf-"))
                        v.evaluateJavascript("(function(){let loops=0;const key=location.hash.match(/^#shelf-([0-9]+)-(.+)$/);if(!key)return;const t=setInterval(()=>{if(++loops>18||location.hash!==key[0]){clearInterval(t);return}const node=[...document.querySelectorAll('.title__listItemText')].filter(e=>e.innerText.trim()===decodeURIComponent(key[2]))[Number(key[1])-1];if(node){clearInterval(t);node.scrollIntoView({block:'center'});node.closest('li').style.outline='2px solid #448aff'}},400)})()",null);
                }
                if(reader==v&&page.equals(restoreUrl)&&restoring)restoreOffset(v);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !"https".equals(r.getUrl().getScheme());}});
        readerLayout=new LinearLayout(this);readerLayout.setOrientation(LinearLayout.VERTICAL);readerLayout.setBackgroundColor(Color.rgb(17,19,25));
        LinearLayout toolbar=new LinearLayout(this);toolbar.setOrientation(LinearLayout.HORIZONTAL);
        Button back=new Button(this);back.setText("닫기");back.setOnClickListener(v->closeReader());toolbar.addView(back);
        Button collect=new Button(this);collect.setText("회차 가져오기");collect.setOnClickListener(v->captureLinks());toolbar.addView(collect,new LinearLayout.LayoutParams(0,-2,1));
        Button read=new Button(this);readButton=read;read.setText("읽음");read.setOnClickListener(v->{String currentUrl=reader.getUrl();if(currentUrl!=null)dashboard.evaluateJavascript("window.manualReadUrl("+JSONObject.quote(trackingId)+","+JSONObject.quote(currentUrl)+","+JSONObject.quote(reader.getTitle()==null?"":reader.getTitle())+")",ignored->{if(current==generation)showState(reader,currentUrl);});});toolbar.addView(read);
        readerLayout.addView(toolbar,new LinearLayout.LayoutParams(-1,-2));readerLayout.addView(reader,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(readerLayout,new FrameLayout.LayoutParams(-1,-1));dashboard.setVisibility(View.GONE);reader.loadUrl(url);
        handler.postDelayed(new Runnable(){public void run(){
            if(reader==null||current!=generation)return;
            String u=reader.getUrl();
            if(u!=null&&!u.equals(activeUrl)){
                activeUrl=u;lastSent=-1;sawScroll=false;marked=false;restoring=false;
                readButton.setText("읽음");showState(reader,u);
            }
            if(foreground&&!restoring&&safe(u)){
                rememberScroll();probe();
            }
            handler.postDelayed(this,750);
        }},750);
    }
    private void showState(WebView view,String url){
        if(view==null||!safe(url))return;
        dashboard.evaluateJavascript("window.readerState("+JSONObject.quote(trackingId)+","+JSONObject.quote(url)+","+JSONObject.quote(view.getTitle()==null?"":view.getTitle())+")",raw->{
            if(reader!=view||!url.equals(view.getUrl()))return;
            marked="true".equals(raw);readButton.setText(marked?"읽음 ✓":"읽음");
        });
    }
    private void probe(){
        if(!foreground||reader==null||checking||restoring||marked||!sawScroll)return;
        WebView view=reader;String url=view.getUrl();
        if(!safe(url))return;
        checking=true;
        view.evaluateJavascript(progressScript+"()",raw->{
            if(view!=reader)return;
            checking=false;
            if(!foreground||!url.equals(view.getUrl())||restoring||marked)return;
            try{
                JSONObject result=new JSONObject(raw);
                if(!result.optBoolean("done")||!url.equals(result.optString("url")))return;
                String js="window.autoRead("+JSONObject.quote(trackingId)+","+JSONObject.quote(url)+","+JSONObject.quote(result.optString("title"))+")";
                checking=true;
                dashboard.evaluateJavascript(js,ok->{
                    if(view!=reader)return;
                    checking=false;
                    if(url.equals(view.getUrl())&&"true".equals(ok)){
                        marked=true;readButton.setText("자동 읽음 ✓");
                    }else if(url.equals(view.getUrl()))sawScroll=false;
                });
            }catch(JSONException ignored){}
        });
    }
    private void restoreOffset(WebView v){
        v.postDelayed(()->{
            if(reader!=v||!restoring||!restoreUrl.equals(v.getUrl()))return;
            v.scrollTo(0,restoreY);
            if(v.getScrollY()+8>=restoreY||++restoreAttempts>=8)restoring=false;
            else restoreOffset(v);
        },450);
    }
    private void rememberScroll(){
        if(reader==null||dashboard==null||restoring||!safe(reader.getUrl())||reader.getProgress()<100)return;
        int y=reader.getScrollY();if(y>0&&lastSent>=0&&y!=lastSent)sawScroll=true;
        if(y==lastSent||marked)return;
        lastSent=y;
        dashboard.evaluateJavascript("window.positionChanged("+JSONObject.quote(trackingId)+","+JSONObject.quote(reader.getUrl())+","+y+")",null);
    }
    private void captureLinks(){if(reader==null)return;String current=reader.getUrl();if(!safe(current))return;String work=trackingId;
        if(PocketScan.series(current)!=null){
            dashboard.evaluateJavascript("window.refreshPocket("+JSONObject.quote(work)+","+JSONObject.quote(current)+")",null);return;
        }
        reader.evaluateJavascript("JSON.stringify(Array.from(document.querySelectorAll('a[href]')).map(a=>({url:a.href,title:(a.innerText||a.getAttribute('aria-label')||a.title||'').trim().slice(0,200)})))",raw->{try{String list=new JSONArray("["+raw+"]").getString(0);dashboard.evaluateJavascript("window.discoverLinks("+JSONObject.quote(work)+","+JSONObject.quote(current)+","+JSONObject.quote(list)+")",null);}catch(Exception e){Toast.makeText(this,"링크 확인 실패",Toast.LENGTH_SHORT).show();}});
    }
    private void closeReader(){rememberScroll();generation++;if(reader!=null){root.removeView(readerLayout);readerLayout=null;reader.destroy();reader=null;dashboard.setVisibility(View.VISIBLE);}}
    @Override protected void onResume(){super.onResume();synchronized(DATA_LOCK){foreground=true;}if(dashboard!=null)dashboard.evaluateJavascript("if(window.reloadShelf)window.reloadShelf()",null);}
    @Override protected void onPause(){rememberScroll();super.onPause();synchronized(DATA_LOCK){foreground=false;}}
    @Override public void onBackPressed(){if(reader!=null){closeReader();return;}super.onBackPressed();}
    @Override protected void onActivityResult(int req,int result,Intent data){super.onActivityResult(req,result,data);if(result!=RESULT_OK||data==null||data.getData()==null)return;try{if(req==41){try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new IOException();out.write(exportJson.getBytes(StandardCharsets.UTF_8));out.flush();Toast.makeText(this,"백업 파일 저장 완료",Toast.LENGTH_SHORT).show();}}else if(req==42){String text=readLimited(getContentResolver().openInputStream(data.getData()),10_000_000);dashboard.evaluateJavascript("window.importShelf("+JSONObject.quote(text)+")",null);}}catch(Exception e){Toast.makeText(this,"파일 처리 실패",Toast.LENGTH_SHORT).show();}}
    @Override protected void onDestroy(){if(scan!=null)scan.cancel();handler.removeCallbacksAndMessages(null);closeReader();scanExecutor.shutdownNow();infoExecutor.shutdownNow();if(dashboard!=null)dashboard.destroy();super.onDestroy();}
}
