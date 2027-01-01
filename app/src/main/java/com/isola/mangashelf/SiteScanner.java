package com.isola.mangashelf;

import org.jsoup.Jsoup;
import org.jsoup.nodes.*;
import org.jsoup.select.Elements;
import org.json.*;
import java.net.*;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;

final class SiteScanner {
    private static final Pattern CHAPTER=Pattern.compile("(?:第\\s*|chapter\\s*|episode\\s*|ep\\.?\\s*|[#＃]\\s*)(\\d+)|(?:^|[^0-9])(\\d+)\\s*(?:話|화|회)",Pattern.CASE_INSENSITIVE);
    static final Pattern SUB=Pattern.compile("(?:^|[^0-9])([0-9]+)([.-])([0-9]+)\\s*(?:話|화|회)");
    static int chapter(String label){
        Matcher sub=SUB.matcher(Normalizer.normalize(label,Normalizer.Form.NFKC));
        if(sub.find())try{return Math.min(100000,Integer.parseInt(sub.group(1)));}catch(NumberFormatException ignored){return 0;}
        Matcher m=CHAPTER.matcher(Normalizer.normalize(label,Normalizer.Form.NFKC));if(!m.find())return 0;try{return Math.min(100000,Integer.parseInt(m.group(1)!=null?m.group(1):m.group(2)));}catch(Exception e){return 0;}}
    static boolean episodeLabel(String label){return CHAPTER.matcher(Normalizer.normalize(label,Normalizer.Form.NFKC)).find()||label.matches("(?is).*(?:番外編|特別編|외전|특별편|bonus|one-shot|読み切り).*");}
    static boolean sameOrigin(String a,String b){try{URL x=new URL(a),y=new URL(b);return x.getProtocol().equals("https")&&y.getProtocol().equals("https")&&x.getHost().equalsIgnoreCase(y.getHost())&&x.getPort()==y.getPort()&&y.getUserInfo()==null;}catch(Exception e){return false;}}
    static boolean allowed(String base,String candidate,String label,boolean custom){try{
        if(!sameOrigin(base,candidate))return false;
        URI b=new URI(base),c=new URI(candidate);
        String bp=Objects.toString(b.getPath(),""),cp=Objects.toString(c.getPath(),"");
        if("pocket.shonenmagazine.com".equalsIgnoreCase(b.getHost())){
            Matcher title=Pattern.compile("^/title/([0-9]+)(?:/episode/[0-9]+)?/?$").matcher(bp);
            if(title.matches())return cp.matches("/title/"+title.group(1)+"/episode/[0-9]+/?");
        }
        if(bp.equals(cp)&&Objects.equals(b.getQuery(),c.getQuery())&&!cp.matches("/episode/[0-9]+/?|/detail/[^/]+/episodes/[^/]+/?|/viewer/[0-9]+/[0-9]+/?"))return false;
        if(custom)return true;
        String host=b.getHost().toLowerCase(Locale.ROOT),lower=cp.toLowerCase(Locale.ROOT);
        if(host.equals("comic-walker.com")||host.endsWith(".comic-walker.com")){Matcher m=Pattern.compile("^(/detail/[^/]+)").matcher(bp);return m.find()&&cp.startsWith(m.group(1)+"/episodes/")&&episodeLabel(label);}
        if(host.equals("shonenjumpplus.com")||host.equals("pocket.shonenmagazine.com")||host.equals("tonarinoyj.jp"))return lower.matches(".*/(?:episode|episodes)/[^/]+/?")&&episodeLabel(label);
        if(host.equals("ynjn.jp")){
            Matcher m=Pattern.compile("^/(?:title|allEpisodeList|viewer)/([0-9]+)(?:/|$)").matcher(bp);
            return m.find()&&cp.matches("/viewer/"+m.group(1)+"/[0-9]+/?");
        }
        return episodeLabel(label)&&(lower.matches(".*(?:/episode[s]?/|/chapter[s]?/|/viewer/|/read/|/comic/|/manga/|/webtoon/|/detail/|/board/|/b/|/gallery/).*")||c.getQuery()!=null);
    }catch(Exception e){return false;}}
    static String[] metadata(String html, String base) {
        Document d=Jsoup.parse(html,base);
        Element title=d.selectFirst("meta[property=og:title][content],meta[name=twitter:title][content]");
        String name=title==null?"":title.attr("content").trim();
        if(base.startsWith("https://pocket.shonenmagazine.com/title/")&&d.selectFirst("h1")!=null)name=d.selectFirst("h1").text();
        if(base.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/episode/.*")&&d.selectFirst(".series-header-title")!=null)name=d.selectFirst(".series-header-title").text();
        if(name.isEmpty())name=d.select("h1").first()==null?d.title():d.select("h1").first().text();
        Element cover=d.selectFirst("meta[property=og:image][content],meta[name=twitter:image][content],link[rel=image_src][href],.cover img[src],img.cover[src]");
        String image=cover==null?"":cover.absUrl(cover.tagName().equals("meta")?"content":cover.tagName().equals("link")?"href":"src");
        if(!image.startsWith("https://"))image="";
        return new String[]{name.substring(0,Math.min(name.length(),150)),image};
    }
    static JSONArray parse(String html,String base,String selector)throws Exception{
        Document doc=Jsoup.parse(html,base);
        boolean jump=base.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/episode/.*");
        boolean walker=base.startsWith("https://comic-walker.com/detail/");
        Elements links=doc.select(!selector.isEmpty()?selector:jump?".js-readable-products-pagination a[href]":walker?"[class*=EpisodesTabContents_episodeList] a[href]":"a[href]");
        LinkedHashMap<String,JSONObject> found=new LinkedHashMap<>();
        for(Element element:links){
            Element link=element.hasAttr("href")?element:element.selectFirst("a[href]");if(link==null)continue;
            String u=link.absUrl("href").split("#",2)[0];
            Element heading=walker?link.selectFirst("[class*=EpisodeThumbnail_title__]"):null;
            String text=(heading==null?element:heading).text().trim();if(text.isEmpty())text=link.attr("aria-label").trim();if(text.isEmpty())text=link.attr("title").trim();if(text.isEmpty()){Element img=link.selectFirst("img[alt]");if(img!=null)text=img.attr("alt").trim();}
            if(text.isEmpty()||text.length()>350||text.matches("(?is).*(?:配信予定|公開予定|予告のみ|공개 예정|업로드 예정).*")||!allowed(base,u,text,!selector.isEmpty()))continue;
            if(!found.containsKey(u)){int n=chapter(text);found.put(u,new JSONObject().put("url",u).put("title",text.substring(0,Math.min(200,text.length()))).put("number",n).put("date",System.currentTimeMillis()).put("read",false));}

        }
        return new JSONArray(found.values());
    }
    static String feedLink(String html,String base){
        for(Element e:Jsoup.parse(html,base).select("link[rel=alternate][href]")){
            String t=e.attr("type"),u=e.absUrl("href");
            if(base.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/.*")&&!u.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/rss/series/[0-9]+/?"))continue;
            if(("application/rss+xml".equals(t)||"application/atom+xml".equals(t))&&sameOrigin(base,u))return u;
        }
        if(base.matches("https://(?:shonenjumpplus[.]com|tonarinoyj[.]jp)/episode/.*")){
            for(Element a:Jsoup.parse(html,base).select("a[href*=/rss/series/]")){
                String href=a.absUrl("href");
                if(sameOrigin(base,href)&&href.matches("https://[^/]+/rss/series/[0-9]+/?"))return href;
            }
        }
        return "";
    }
}
