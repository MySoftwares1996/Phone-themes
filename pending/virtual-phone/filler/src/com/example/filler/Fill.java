package com.example.filler;
import android.app.Activity; import android.content.*; import android.graphics.*; import android.net.Uri; import android.os.Bundle; import android.provider.*; import android.util.Log; import java.io.*; import java.util.*;
/** Made-up people and calls for the test phone: many of each, with everything odd that real ones have. */
public class Fill extends Activity {
  static final String[] FIRST={"Asha","Ravi","Meena","Kiran","Lata","Arjun","Divya","Suresh","Priya","Mohan","Zoya","Ömer","Łukasz","José","Élodie","Ольга","李","अनिता","రవి","Nina","Oscar","Petra","Quinn","Rosa","Uma","Vera","Will","Xena","Yusuf","Bo"};
  static final String[] LAST={"Test","Sample","Demo","Mock","Trial","Example","Dummy","Proof"};
  public void onCreate(Bundle b){ super.onCreate(b); final int people=getIntent().getIntExtra("people",500), calls=getIntent().getIntExtra("calls",1500);
    new Thread(){ public void run(){ try { long t=System.currentTimeMillis(); people(people); Log.i("FILL","people "+(System.currentTimeMillis()-t)); calls(calls,people); Log.i("FILL","done "+(System.currentTimeMillis()-t)); } catch(Throwable e){ Log.e("FILL","failed",e); } finish(); } }.start(); }
  static String number(int i){ return "+91555"+String.format(Locale.US,"%07d",1000+i*37); }
  static String name(int i){ String n=FIRST[i%FIRST.length]+" "+LAST[(i/FIRST.length)%LAST.length]+(i>=240?" "+(i/240+1):""); if(i%97==5) n+=" who has a very long name that does not fit on any line of any phone"; if(i%61==7) n+=" \uD83C\uDF3A"; return n; }
  byte[] face(int i){ Bitmap m=Bitmap.createBitmap(192,192,Bitmap.Config.RGB_565); Canvas c=new Canvas(m); c.drawColor(Color.HSVToColor(new float[]{(i*47)%360,.6f,.9f})); Paint p=new Paint(1); p.setColor(Color.WHITE); c.drawCircle(96,76,34,p); c.drawCircle(96,180,64,p); ByteArrayOutputStream o=new ByteArrayOutputStream(); m.compress(Bitmap.CompressFormat.JPEG,80,o); return o.toByteArray(); }
  void people(int n) throws Exception { ArrayList<ContentProviderOperation> ops=new ArrayList<>(); Uri D=ContactsContract.Data.CONTENT_URI;
    for(int i=0;i<n;i++){ int at=ops.size(); ops.add(ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI).withValue("account_type",null).withValue("account_name",null).withValue("starred",i%40==3?1:0).build());
      ops.add(ContentProviderOperation.newInsert(D).withValueBackReference("raw_contact_id",at).withValue("mimetype","vnd.android.cursor.item/name").withValue("data1",name(i)).build());
      if(i%50!=9) ops.add(ContentProviderOperation.newInsert(D).withValueBackReference("raw_contact_id",at).withValue("mimetype","vnd.android.cursor.item/phone_v2").withValue("data1",number(i)).withValue("data2",2).build());
      if(i%25==4) for(int k=1;k<3;k++) ops.add(ContentProviderOperation.newInsert(D).withValueBackReference("raw_contact_id",at).withValue("mimetype","vnd.android.cursor.item/phone_v2").withValue("data1",number(5000+i*3+k)).withValue("data2",k==1?1:3).build());
      if(i%9==0) ops.add(ContentProviderOperation.newInsert(D).withValueBackReference("raw_contact_id",at).withValue("mimetype","vnd.android.cursor.item/photo").withValue("data15",face(i)).build());
      if(ops.size()>180||i==n-1){ getContentResolver().applyBatch(ContactsContract.AUTHORITY,ops); ops.clear(); } } }
  void calls(int n,int people){ Random r=new Random(7); long now=System.currentTimeMillis(); ArrayList<ContentValues> all=new ArrayList<>();
    for(int i=0;i<n;i++){ ContentValues v=new ContentValues(); int who=r.nextInt(10)<7? r.nextInt(30): r.nextInt(Math.max(1,people)); int kind=r.nextInt(10); String num=number(who);
      if(kind==0) num="555"+String.format(Locale.US,"%04d",r.nextInt(900)); if(kind==1) num="0"+num.substring(3); int type=new int[]{1,1,2,2,2,3,3,5,1,2}[r.nextInt(10)];
      v.put("date",now-(long)i*i*9000L-(long)r.nextInt(600000)); v.put("type",type); v.put("duration",type==3||type==5?0:r.nextInt(5)==0?r.nextInt(9000):r.nextInt(300)); v.put("new",0); v.put("is_read",1);
      if(i%70==11){ v.put("number",""); v.put("presentation",2); } else { v.put("number",num); v.put("presentation",1); } all.add(v); }
    // Made on purpose: a missed call, and three of the same person's calls after it.
    String who=number(3); int[] t={3,2,1,1}; for(int k=0;k<4;k++){ ContentValues v=new ContentValues(); v.put("number",who); v.put("presentation",1); v.put("type",t[k]); v.put("duration",k==0?0:20); v.put("new",k==0?1:0); v.put("is_read",k==0?0:1); v.put("date",now-(4-k)*60000L); all.add(v); }
    getContentResolver().bulkInsert(CallLog.Calls.CONTENT_URI,all.toArray(new ContentValues[0])); }
}
