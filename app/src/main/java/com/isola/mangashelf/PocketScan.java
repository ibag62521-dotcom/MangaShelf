package com.isola.mangashelf;

import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.widget.FrameLayout;
import org.json.*;
import java.util.*;
import java.util.function.Consumer;

/** Isolated from the native dashboard bridge. Never clicks a reader or purchase control. */
final class PocketScan {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final FrameLayout root;
    private final WebView page;
    private final String script,series;
    private final Consumer<String> callback;
    private final Map<String,JSONObject> links=new LinkedHashMap<>();
    private int expected,stable;
    private String current;
    private boolean closed;

    PocketScan(FrameLayout root,String url,String script,Consumer<String> callback){
        this.root=root;this.callback=callback;this.script=script;
        series=series(url);
        if(series==null)throw new IllegalArgumentException();
        page=new WebView(root.getContext());
        WebSettings s=page.getSettings();s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setLoadsImagesAutomatically(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
                return !series.equals(series(r.getUrl().toString()));
            }
        });
        page.setAlpha(0);page.setFocusable(false);page.setImportantForAccessibility(WebView.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        root.addView(page,0,new FrameLayout.LayoutParams(-1,-1));
        page.loadUrl(series.matches("[0-9]+")?"https://pocket.shonenmagazine.com/title/"+series:
            series.startsWith("ynjn.jp/")?"https://ynjn.jp/allEpisodeList/"+series.substring("ynjn.jp/".length()):url);
        handler.postDelayed(this::sample,1000);
        handler.postDelayed(this::finish,series.equals("shonenjumpplus.com")||series.equals("tonarinoyj.jp")?100000:45000);
    }
    static String series(String url){
        if(url==null)return null;
        if(url.matches("https://comic-walker[.]com/detail/[A-Za-z0-9_-]+(?:/episodes/[A-Za-z0-9_-]+)?/?(?:[?#].*)?"))
            return "comic-walker.com/"+Uri.parse(url).getPathSegments().get(1);
        if(url.matches("https://ynjn[.]jp/(?:title|viewer|allEpisodeList)/[0-9]+(?:/[0-9]+)?/?(?:[?#].*)?"))
            return "ynjn.jp/"+Uri.parse(url).getPathSegments().get(1);
        if(url.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/episode/[0-9]+/?(?:[?#].*)?"))
            return Uri.parse(url).getHost();
        if(!url.matches("https://pocket[.]shonenmagazine[.]com/title/[0-9]+(?:/episode/[0-9]+)?/?(?:[?#].*)?"))return null;
        return Uri.parse(url).getPathSegments().get(1);
    }
    private void sample(){
        if(closed)return;
        String url=page.getUrl();
        if(!series.equals(series(url))){handler.postDelayed(this::sample,800);return;}
        page.evaluateJavascript(script+"("+JSONObject.quote(series)+")",raw->{
            if(closed)return;
            try{
                JSONObject result=new JSONObject(raw);
                current=url;
                expected=Math.max(expected,result.optInt("expected"));
                int old=links.size();JSONArray list=result.getJSONArray("links");
                for(int i=0;i<list.length();i++){
                    JSONObject e=list.getJSONObject(i);String href=e.getString("url");
                    if(series.equals(series(href))&&(!series.matches("[0-9]+")||href.contains("/episode/")))links.put(href,e);
                }
                stable=old==links.size()&&!result.optBoolean("expanded")?stable+1:0;
                if(expected>0&&links.size()>=expected||stable>=8&&links.size()>1||stable>=16){finish();return;}
            }catch(Exception ignored){}
            handler.postDelayed(this::sample,800);
        });
    }
    private void finish(){
        if(closed)return;
        cancel();
        try{
            JSONObject result=new JSONObject();
            if(links.isEmpty())result.put("error","공개 회차를 확인할 수 없습니다.");
            else result.put("links",new JSONArray(links.values())).put("expected",expected).put("current",current);
            callback.accept(result.toString());
        }catch(Exception e){callback.accept("{\"error\":\"목록 처리 실패\"}");}
    }
    void cancel(){
        if(closed)return;
        closed=true;handler.removeCallbacksAndMessages(null);root.removeView(page);page.destroy();
    }
}
