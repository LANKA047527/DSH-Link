package local.dsh.link;
import android.app.*;
import android.os.*;
import android.content.*;
import android.media.*;
import android.media.projection.*;
import android.hardware.display.*;
import android.net.*;
import android.util.DisplayMetrics;
import android.view.*;
import java.io.*;
import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicReference;

public class Mirror extends Service {
    static volatile boolean active, connected;
    static volatile String status="未共享", code="";
    private static final AtomicReference<String> text=new AtomicReference<>();
    static synchronized boolean offer(String s){return connected && text.compareAndSet(null,s);}
    private static synchronized void connection(boolean on){connected=on;text.set(null);}
    private volatile boolean done;
    private volatile LocalServerSocket server;
    private volatile LocalSocket peer;
    private MediaProjection projection;
    private final SecureRandom rng=new SecureRandom();
    private final Handler main=new Handler(Looper.getMainLooper());
    private final MediaProjection.Callback callback=new MediaProjection.Callback(){
        @Override public void onStop(){stopSelf();}
    };
    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i==null || "STOP".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        if(active)return START_NOT_STICKY;
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("mirror","USB 投屏",NotificationManager.IMPORTANCE_LOW));
        PendingIntent end=PendingIntent.getService(this,0,new Intent(this,Mirror.class).setAction("STOP"),PendingIntent.FLAG_IMMUTABLE);
        PendingIntent app=PendingIntent.getActivity(this,1,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
        startForeground(17,new Notification.Builder(this,"mirror").setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("DSH Link 正在共享屏幕").setContentText("USB 投屏 · 点此查看连接状态")
            .setContentIntent(app).setOngoing(true).addAction(android.R.drawable.ic_delete,"停止共享",end).build());
        try{
            Intent access=i.getParcelableExtra("grant");
            projection=getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,access);
            projection.registerCallback(callback,main);
            active=true;status="正在初始化…";
            new Thread(this::run,"DSH-AVC").start();
        }catch(Exception e){status="共享授权失败，请重试";stopSelf();}
        return START_NOT_STICKY;
    }
    private static byte[] bytes(ByteBuffer b){
        if(b==null)return new byte[0];
        ByteBuffer copy=b.duplicate();byte[] result=new byte[copy.remaining()];copy.get(result);return result;
    }
    private static byte[] join(byte[] a,byte[] b){
        byte[] result=java.util.Arrays.copyOf(a,a.length+b.length);
        System.arraycopy(b,0,result,a.length,b.length);return result;
    }
    private void run(){
        MediaCodec codec=null;Surface surface=null;VirtualDisplay display=null;
        try{
            DisplayMetrics dm=new DisplayMetrics();
            getSystemService(WindowManager.class).getDefaultDisplay().getRealMetrics(dm);
            float scale=Math.min(1f,Math.min(1280f/Math.max(dm.widthPixels,dm.heightPixels),720f/Math.min(dm.widthPixels,dm.heightPixels)));
            int w=Math.max(16,Math.round(dm.widthPixels*scale/16)*16);
            int h=Math.max(16,Math.round(dm.heightPixels*scale/16)*16);
            MediaFormat f=MediaFormat.createVideoFormat("video/avc",w,h);
            f.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
            f.setInteger(MediaFormat.KEY_BIT_RATE,3000000);
            f.setInteger(MediaFormat.KEY_FRAME_RATE,30);
            f.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,1);
            f.setInteger(MediaFormat.KEY_PROFILE,MediaCodecInfo.CodecProfileLevel.AVCProfileBaseline);
            f.setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER,500000L);
            codec=MediaCodec.createEncoderByType("video/avc");codec.configure(f,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
            surface=codec.createInputSurface();codec.start();
            server=new LocalServerSocket("dsh_link_v1");
            if(done)return;
            int attempts=0;
            code=String.format(Locale.US,"%08d",rng.nextInt(100000000));
            byte[] config=new byte[0];
            while(!done){
                status="等待 USB 配对  ·  "+w+" × "+h;
                LocalSocket s=server.accept();peer=s;
                if(done){s.close();break;}
                try{
                    s.setSoTimeout(4500);
                    int uid=s.getPeerCredentials().getUid();
                    if(uid!=2000 && uid!=0)continue;
                    byte[] pass=new byte[8];new DataInputStream(s.getInputStream()).readFully(pass);
                    if(!code.equals(new String(pass,java.nio.charset.StandardCharsets.US_ASCII))){
                        if(++attempts>=5)throw new SecurityException("配对错误过多");
                        continue;
                    }
                    attempts=0;
                    DataOutputStream out=new DataOutputStream(new BufferedOutputStream(s.getOutputStream(),65536));
                    if(display==null){
                        display=projection.createVirtualDisplay("DSH Link",w,h,dm.densityDpi,
                          DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,surface,null,main);
                        if(display==null)throw new IllegalStateException("display");
                    }else display.setSurface(surface);
                    Bundle options=new Bundle();options.putInt(MediaCodec.PARAMETER_KEY_REQUEST_SYNC_FRAME,0);
                    codec.setParameters(options);
                    status="正在共享  ·  "+w+" × "+h;
                    if(done)break;
                    connection(true);
                    boolean waitKey=true;
                    MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
                    while(!done){
                        int n=codec.dequeueOutputBuffer(info,50000);
                        if(n==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                            MediaFormat fmt=codec.getOutputFormat();
                            config=join(bytes(fmt.getByteBuffer("csd-0")),bytes(fmt.getByteBuffer("csd-1")));
                        }else if(n>=0){
                            byte[] data;
                            try{data=bytes(codec.getOutputBuffer(n));}finally{codec.releaseOutputBuffer(n,false);}
                            if((info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)!=0){if(data.length>0)config=data;continue;}
                            boolean key=(info.flags&MediaCodec.BUFFER_FLAG_KEY_FRAME)!=0;
                            if(data.length==0 || (waitKey&&!key))continue;
                            waitKey=false;
                            if(key)data=join(config,data);
                            packet(out,key?1:2,data);
                        }
                        String msg=text.getAndSet(null);
                        if(msg!=null)packet(out,3,msg.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    }
                }catch(IOException disconnected){ /* USB unplugged */ }
                finally{
                    connection(false);
                    if(!done && display!=null)display.setSurface(null);
                    try{s.close();}catch(Exception ignored){}
                    peer=null;
                    if(!done && status.startsWith("正在共享")){
                        code=String.format(Locale.US,"%08d",rng.nextInt(100000000));
                        MediaCodec.BufferInfo drain=new MediaCodec.BufferInfo();
                        for(int j=0;j<64;j++){int n=codec.dequeueOutputBuffer(drain,10000);if(n<0)break;codec.releaseOutputBuffer(n,false);}
                    }
                }
            }
        }catch(Exception e){
            if(!done)status="共享停止 · "+e.getClass().getSimpleName();
        }finally{
            closeSockets();
            if(display!=null)display.release();
            if(surface!=null)surface.release();
            if(codec!=null)codec.release();
            if(!done)main.post(()->stopSelf());
        }
    }
    private void packet(DataOutputStream out,int kind,byte[] data)throws IOException{
        out.writeByte(kind);out.writeInt(data.length);out.write(data);out.flush();
    }
    private void closeSockets(){
        try{if(peer!=null)peer.close();}catch(Exception ignored){}
        try{if(server!=null)server.close();}catch(Exception ignored){}
    }
    @Override public void onDestroy(){
        done=true;active=false;connection(false);code="";
        if(!status.startsWith("共享停止"))status="未共享";
        closeSockets();
        if(projection!=null){projection.unregisterCallback(callback);projection.stop();}
        stopForeground(true);super.onDestroy();
    }
}