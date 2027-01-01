package com.isola.mangashelf;
import android.content.Context;
import android.util.AtomicFile;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class BackupStore {
    private final File dir;
    BackupStore(Context ctx){dir=new File(ctx.getFilesDir(),"shelf-backups");}
    private File[] files(){File[] files=dir.listFiles((d,n)->n.matches("backup-[0-9]+\\.json"));if(files==null)return new File[0];Arrays.sort(files,(a,b)->Long.compare(b.lastModified(),a.lastModified()));return files;}
    synchronized void save(String data,boolean force)throws Exception{
        if(data==null||data.isEmpty()||data.getBytes(StandardCharsets.UTF_8).length>10_000_000)throw new IOException("백업 크기 오류");
        JSONObject state=new JSONObject(data);if(state.optJSONArray("works")==null)throw new IOException("잘못된 데이터");if(!force&&state.getJSONArray("works").length()==0)return;if(!force&&state.optJSONObject("settings")!=null&&!state.optJSONObject("settings").optBoolean("autoBackup",true))return;
        File[] previous=files();if(!force&&previous.length>0&&System.currentTimeMillis()-previous[0].lastModified()<24*60*60*1000L)return;
        if(!dir.exists()&&!dir.mkdirs())throw new IOException("백업 폴더 생성 실패");
        File file=new File(dir,"backup-"+System.currentTimeMillis()+".json");AtomicFile atomic=new AtomicFile(file);FileOutputStream stream=null;
        try{stream=atomic.startWrite();stream.write(data.getBytes(StandardCharsets.UTF_8));atomic.finishWrite(stream);}catch(Exception e){if(stream!=null)atomic.failWrite(stream);throw e;}
        File[] all=files();for(int i=5;i<all.length;i++)if(!all[i].delete())android.util.Log.w("MangaShelf","Old backup not removed");
    }
    synchronized JSONArray list()throws JSONException{JSONArray a=new JSONArray();for(File f:files())a.put(new JSONObject().put("id",f.getName()).put("time",f.lastModified()).put("size",f.length()));return a;}
    synchronized String read(String id)throws Exception{
        if(id==null||!id.matches("backup-[0-9]+\\.json"))throw new IOException("백업 파일이 올바르지 않습니다.");
        File f=new File(dir,id);if(!f.isFile()||f.length()>10_000_000)throw new IOException("백업을 찾을 수 없습니다.");
        return new String(new AtomicFile(f).readFully(),StandardCharsets.UTF_8);
    }
}
