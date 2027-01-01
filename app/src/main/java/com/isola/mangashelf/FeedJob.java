package com.isola.mangashelf;

import android.Manifest;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Xml;
import org.xmlpull.v1.XmlPullParser;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.net.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.*;

public class FeedJob extends JobService {
    private volatile boolean stopped;
    public static void schedule(Context ctx){
        JobScheduler js=ctx.getSystemService(JobScheduler.class);
        int interval=30;boolean enabled=true;
        try{String raw=ctx.getSharedPreferences("data",0).getString("shelf","");if(!raw.isEmpty()){JSONObject settings=new JSONObject(raw).optJSONObject("settings");if(settings!=null){interval=Math.max(15,Math.min(720,settings.optInt("interval",30)));enabled=settings.optBoolean("autoCheck",true);}}}catch(Exception ignored){}
        if(!enabled){js.cancel(704);return;}
        JobInfo existing=js.getPendingJob(704);long period=interval*60000L;
        if(existing==null||existing.getIntervalMillis()!=period)js.schedule(new JobInfo.Builder(704,new ComponentName(ctx,FeedJob.class)).setPeriodic(period).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }
    @Override public boolean onStartJob(JobParameters params){
        if(MainActivity.foreground)return false;stopped=false;
        new Thread(()->{try{check();}finally{if(!stopped)jobFinished(params,false);}},"mangashelf-feeds").start();return true;
    }
    @Override public boolean onStopJob(JobParameters params){stopped=true;return true;}
    private static boolean safe(String s){try{URL u=new URL(s);return "https".equalsIgnoreCase(u.getProtocol())&&u.getUserInfo()==null&&!u.getHost().isEmpty();}catch(Exception e){return false;}}
    private static class TemporaryHttpError extends IOException {
        TemporaryHttpError(int status){super("HTTP "+status);}
    }
    static String fetch(String s)throws Exception{
        for(int attempt=0;;attempt++){
            try{return request(s);}
            catch(SocketTimeoutException|SocketException|UnknownHostException|TemporaryHttpError e){
                if(attempt>=1||Thread.currentThread().isInterrupted())throw e;
                Thread.sleep(900);
            }
        }
    }
    private static String request(String s)throws Exception{
        if(!safe(s))throw new IOException("HTTPS 주소가 필요합니다.");
        URL u=new URL(s);
        for(int i=0;i<5;i++){HttpURLConnection c=(HttpURLConnection)u.openConnection();try{c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setRequestProperty("Accept","application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json");int code=c.getResponseCode();if(code>=300&&code<400){String location=c.getHeaderField("Location");if(location==null)throw new IOException("리디렉션 실패");u=new URL(u,location);if(!safe(u.toString()))throw new IOException("HTTPS 리디렉션이 필요합니다.");continue;}if(code==408||code==502||code==503||code==504)throw new TemporaryHttpError(code);if(code!=200)throw new IOException("HTTP "+code);try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>2000000)throw new IOException("피드 크기 제한");out.write(b,0,n);}return out.toString("UTF-8");}}finally{c.disconnect();}}
        throw new IOException("리디렉션 한도 초과");
    }
    private static int chapter(String title){Matcher m=Pattern.compile("(?:第\\s*|chapter\\s*|ep\\.?\\s*)(\\d+)|(?:^|\\s)(\\d+)\\s*(?:話|화|회)",Pattern.CASE_INSENSITIVE).matcher(title);if(!m.find())return 0;try{return Math.min(100000,Integer.parseInt(m.group(1)!=null?m.group(1):m.group(2)));}catch(Exception e){return 0;}}
    private static long date(String s){try{return Instant.parse(s).toEpochMilli();}catch(Exception e){try{return ZonedDateTime.parse(s,DateTimeFormatter.RFC_1123_DATE_TIME).toInstant().toEpochMilli();}catch(Exception e2){return System.currentTimeMillis();}}}
    private static JSONArray parse(String xml,String base)throws Exception{
        XmlPullParser p=Xml.newPullParser();p.setInput(new StringReader(xml));JSONArray entries=new JSONArray();String title="",link="",time="";String container=null;boolean valid=false;
        for(int event=p.getEventType();event!=XmlPullParser.END_DOCUMENT;event=p.next()){
            String n=p.getName();if(event==XmlPullParser.START_TAG){
                if(p.getDepth()==1){valid="rss".equalsIgnoreCase(n)||"feed".equalsIgnoreCase(n)||"RDF".equalsIgnoreCase(n);if(!valid)throw new IOException("RSS/Atom 형식이 아닙니다.");}
                if("item".equals(n)||"entry".equals(n)){container=n;title="";link="";time="";}
                else if(container!=null){if("title".equals(n))title=p.nextText();else if("link".equals(n)){String href=p.getAttributeValue(null,"href"),rel=p.getAttributeValue(null,"rel");if(href!=null){if(rel==null||"alternate".equals(rel))link=href;}else link=p.nextText();}else if("pubDate".equals(n)||"published".equals(n)||"updated".equals(n))time=p.nextText();}
            }else if(event==XmlPullParser.END_TAG&&container!=null&&container.equals(n)){if(!link.trim().isEmpty()){String u=new URL(new URL(base),link.trim()).toString();if(safe(u))entries.put(new JSONObject().put("title",title.isEmpty()?"새 회차":title).put("url",u).put("date",date(time)).put("number",SiteScanner.chapter(title)).put("read",false));}container=null;}
        }if(!valid)throw new IOException("RSS/Atom 형식이 아닙니다.");return entries;
    }
    static JSONArray scan(JSONObject w)throws Exception{
        String feed=w.optString("feed"), mode=w.optString("sourceMode","auto"), url=w.optString("url");
        if("manual".equals(mode))return new JSONArray();
        if(!feed.isEmpty()&&!"html".equals(mode))return parse(fetch(feed),feed);
        if("rss".equals(mode))throw new IOException("RSS 주소를 등록하세요.");
        String html=fetch(url);
        JSONArray entries=SiteScanner.parse(html,url,w.optString("selector"));
        if(entries.length()==0&&"auto".equals(mode)){String discovered=SiteScanner.feedLink(html,url);if(!discovered.isEmpty())entries=parse(fetch(discovered),discovered);}
        if(entries.length()==0)throw new IOException("공개 회차 링크를 찾지 못했습니다. 작품 상세 페이지 또는 선택자를 확인하세요.");
        return entries;
    }
    static JSONObject scanAll(JSONObject work)throws Exception{
        LinkedHashMap<String,JSONObject> combined=new LinkedHashMap<>();List<String> warnings=new ArrayList<>();int success=0;
        JSONArray sources=work.optJSONArray("sources");List<JSONObject> targets=new ArrayList<>();targets.add(work);
        if(sources!=null)for(int i=0;i<Math.min(8,sources.length());i++){String url=sources.optString(i);if(safe(url))targets.add(new JSONObject().put("url",url).put("sourceMode","auto").put("selector",""));}
        for(JSONObject target:targets){try{JSONArray episodes=scan(target);success++;for(int i=0;i<episodes.length();i++){JSONObject e=episodes.getJSONObject(i);combined.put(e.getString("url"),e);}}catch(Exception e){warnings.add(target.optString("url")+" · "+e.getMessage());}}
        if(success==0)throw new IOException(warnings.isEmpty()?"확인 실패":String.join(" / ",warnings));
        JSONArray episodes=new JSONArray();for(JSONObject e:combined.values()){episodes.put(e);}
        return new JSONObject().put("episodes",episodes).put("warning",warnings.isEmpty()?"":"일부 연재처 확인 실패: "+String.join(" / ",warnings));
    }
    static String urlKey(String url){
        String base=url.split("#",2)[0];
        if(url.matches("https://ynjn[.]jp/allEpisodeList/[0-9]+#shelf-.*"))return url;
        if(base.startsWith("https://pocket.shonenmagazine.com/title/")||base.matches("https://(?:(?:tonarinoyj[.]jp|shonenjumpplus[.]com)/episode/[0-9]+|comic-walker[.]com/detail/[A-Za-z0-9_-]+/episodes/[A-Za-z0-9_-]+|ynjn[.]jp/viewer/[0-9]+/[0-9]+)/?(?:[?].*)?"))return base.split("[?]",2)[0].replaceFirst("/$","");
        String[] pair=base.split("[?]",2);List<String> args=new ArrayList<>();
        if(pair.length>1)for(String q:pair[1].split("&"))if(!q.matches("(?i)(?:utm_[^=]*|fbclid|gclid|twclid|igshid)(?:=.*)?"))args.add(q);
        Collections.sort(args);return pair[0].replaceFirst("/$","")+(args.isEmpty()?"":"?"+String.join("&",args));
    }
    static String episodeKey(JSONObject e){
        int n=e.optInt("number");String t=java.text.Normalizer.normalize(e.optString("title").replaceAll("([①-⑳])","($1)"),java.text.Normalizer.Form.NFKC);
        if(n<=0)n=SiteScanner.chapter(t);
        if(n<=0||t.matches("(?is).*(?:番外編|特別編|외전|특별편|bonus|おまけ).*"))return "url:"+urlKey(e.optString("url"));
        Matcher sub=SiteScanner.SUB.matcher(t);
        if(sub.find())return "n:"+SiteScanner.chapter(t)+(sub.group(2).equals(".")?":decimal:":":")+sub.group(3);
        String tail=t.replaceFirst("(?is)^.*?(?:第\\s*\\d+\\s*話|\\d+\\s*(?:화|회|話)|(?:episode|chapter|ep\\.?|#)\\s*\\d+)","");
        Matcher part=Pattern.compile("(?:[(【\\[「\\s]|^)(前編|後編|前篇|後篇|中編|상편|중편|하편|전편|후편|[前後上中下])(?=[)】\\]」\\s]|$)").matcher(tail);
        String x="";
        if(part.find()){
            x=part.group(1);
            if(x.startsWith("前")||x.equals("전편"))x="前";else if(x.startsWith("後")||x.equals("후편"))x="後";
            else if(x.startsWith("中")||x.equals("중편"))x="中";else if(x.equals("상편"))x="上";else if(x.equals("하편"))x="下";
        }else{
            part=Pattern.compile("(?i)^\\s*[】\\]]?\\s*(?:[.(\\[–-]\\s*|part\\s*)(\\d+|[a-c]\\b)|^\\s*([a-c]\\b)").matcher(tail);
            if(part.find())x=(part.group(1)==null?part.group(2):part.group(1)).toLowerCase(Locale.ROOT);
        }
        return "n:"+n+(x.isEmpty()?"":":"+x);
    }
    private void check(){
        android.content.SharedPreferences prefs=getSharedPreferences("data",0);int added=0;
        try{String raw=prefs.getString("shelf","");if(raw.isEmpty())return;JSONObject original=new JSONObject(raw);if(!original.getJSONObject("settings").optBoolean("autoCheck",true))return;JSONArray works=original.getJSONArray("works");
            for(int i=0;i<works.length();i++){if(stopped||MainActivity.foreground)return;JSONObject w=works.getJSONObject(i);String feed=w.optString("feed");if("ended".equals(w.optString("serial"))||"manual".equals(w.optString("sourceMode"))||"finished".equals(w.optString("status"))||"paused".equals(w.optString("status")))continue;JSONArray entries=null;String error="";try{JSONObject result=scanAll(w);entries=result.getJSONArray("episodes");error=result.optString("warning");}catch(Exception e){error="확인 실패: "+e.getMessage();}
                synchronized(MainActivity.DATA_LOCK){if(stopped||MainActivity.foreground)return;JSONObject current=new JSONObject(prefs.getString("shelf",""));JSONArray list=current.getJSONArray("works");for(int j=0;j<list.length();j++){JSONObject target=list.getJSONObject(j);if(!target.optString("id").equals(w.optString("id"))||!target.optString("feed").equals(feed)||!target.optString("url").equals(w.optString("url"))||!target.optString("sourceMode").equals(w.optString("sourceMode"))||!target.optString("sources").equals(w.optString("sources")))continue;boolean initial=target.optLong("checkedAt")==0;target.put("checkError",error);target.put("checkedAt",System.currentTimeMillis());
                    if(entries!=null){JSONArray episodes=target.optJSONArray("episodes");if(episodes==null)episodes=new JSONArray();LinkedHashMap<String,JSONObject> all=new LinkedHashMap<>();for(int k=0;k<episodes.length();k++){JSONObject e=episodes.getJSONObject(k);all.put(urlKey(e.optString("url")),e);}Set<String> known=new HashSet<>(),read=new HashSet<>();for(JSONObject e:all.values()){String key=episodeKey(e);known.add(key);if(e.optBoolean("read"))read.add(key);}int latest=target.optInt("latest"),count=0;for(int k=0;k<entries.length();k++){JSONObject e=entries.getJSONObject(k);String url=urlKey(e.getString("url"));int num=e.optInt("number");latest=Math.max(latest,num);if(!all.containsKey(url)){String key=episodeKey(e);e.put("read",(num>0&&num<=target.optInt("manualRead",target.optInt("read")))||read.contains(key));all.put(url,e);if(!e.optBoolean("read")&&known.add(key)&&(num==0||num>=target.optInt("latest")))count++;}}ArrayList<JSONObject> sorted=new ArrayList<>(all.values());sorted.sort((a,b)->Long.compare(b.optLong("date"),a.optLong("date")));JSONArray merged=new JSONArray();for(int k=0;k<sorted.size();k++)merged.put(sorted.get(k));target.put("episodes",merged);target.put("latest",latest);if(count>0){target.put("updated",System.currentTimeMillis());if(!initial&&target.optBoolean("notifications",true))added+=count;}}
                    if(current.toString().getBytes(StandardCharsets.UTF_8).length<=10000000)prefs.edit().putString("shelf",current.toString()).commit();else return;break;
                }}
            }
            synchronized(MainActivity.DATA_LOCK){if(stopped||MainActivity.foreground)return;JSONObject current=new JSONObject(prefs.getString("shelf",""));JSONObject settings=current.getJSONObject("settings");settings.put("lastCheck",System.currentTimeMillis());prefs.edit().putString("shelf",current.toString()).commit();try{new BackupStore(this).save(current.toString(),false);}catch(Exception ignored){}if(added>0&&settings.optBoolean("notifications",true))notifyUpdates(added);}
        }catch(Exception ignored){}
    }
    private void notifyUpdates(int n){if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;NotificationManager manager=getSystemService(NotificationManager.class);manager.createNotificationChannel(new NotificationChannel("updates","새 회차",NotificationManager.IMPORTANCE_DEFAULT));PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);manager.notify(1,new Notification.Builder(this,"updates").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("MangaShelf").setContentText("새로운 회차 "+n+"개를 확인했습니다.").setContentIntent(open).setAutoCancel(true).build());}
}
