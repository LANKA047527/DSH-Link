package local.dsh.link;
import android.app.*;
import android.os.*;
import android.content.*;
import android.media.projection.MediaProjectionManager;
import android.widget.*;
import android.view.*;
import android.graphics.Color;

public class MainActivity extends Activity {
    private TextView state, pin;
    private EditText draft;
    private Button start, stop, send;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable update = new Runnable(){
        public void run(){
            boolean active = Mirror.active;
            state.setText(Mirror.status);
            pin.setText(Mirror.connected ? "已配对" : active ? Mirror.code : "— — — —");
            start.setEnabled(!active);
            stop.setEnabled(active);
            send.setEnabled(Mirror.connected);
            main.postDelayed(this,500);
        }
    };
    int dp(int n){ return Math.round(n*getResources().getDisplayMetrics().density); }
    LinearLayout box;
    TextView label(String s,int size,int color){
        TextView v=new TextView(this); v.setTextSize(size); v.setTextColor(color);v.setText(s);
        v.setPadding(0,dp(7),0,dp(7));box.addView(v);return v;
    }
    Button action(String s,int color,View.OnClickListener listener){
        Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextColor(Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(color));b.setOnClickListener(listener);
        box.addView(b,-1,dp(56));return b;
    }
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        ScrollView page=new ScrollView(this);
        box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setPadding(dp(24),dp(48),dp(24),dp(44));
        page.addView(box);page.setBackgroundColor(0xfff3f7f9);setContentView(page);
        label("DSH  /  USB",14,0xff00695c);
        label("手机投屏",32,0xff142938);
        state=label("",16,0xff00695c);
        label("在电脑的「手机屏幕」面板输入本次配对码。共享期间，电脑能看到屏幕上的消息和其他敏感内容。",15,0xff506270);
        pin=label("",34,0xff142938);pin.setLetterSpacing(0.12f);pin.setGravity(Gravity.CENTER);
        start=action("开始共享  ·  720p",0xff00695c,v->{
            if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=0){
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},7);return;
            }
            project();
        });
        stop=action("结束共享",0xff9f4038,v->stopService(new Intent(this,Mirror.class)));
        label("分享选中的文字",21,0xff142938);
        label("可从聊天应用分享文字到 DSH Link，也可以粘贴。确认后仅发送到当前连接的面板。",14,0xff506270);
        draft=new EditText(this);draft.setMinLines(2);draft.setMaxLines(6);draft.setHint("检查要发送的内容");box.addView(draft,-1,-2);
        send=action("发送文字到电脑",0xff204861,v->{
            String s=draft.getText().toString();
            if(s.trim().isEmpty() || s.length()>4000){draft.setError("请输入 1 至 4000 个字符");return;}
            new AlertDialog.Builder(this).setTitle("发给当前连接的电脑？").setMessage(s)
              .setNegativeButton("取消",null).setPositiveButton("发送",(d,w)->{
                  if(Mirror.offer(s))draft.setText("");else Toast.makeText(this,"连接不可用或正在发送",Toast.LENGTH_SHORT).show();
              }).show();
        });
        receive(getIntent());
    }
    void project(){startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),1);}
    @Override public void onRequestPermissionsResult(int n,String[] p,int[] r){
        super.onRequestPermissionsResult(n,p,r);
        if(n==7 && r.length>0 && r[0]==0)project();
        else Toast.makeText(this,"请允许显示共享状态和停止按钮",Toast.LENGTH_LONG).show();
    }
    void receive(Intent i){
        if(Intent.ACTION_SEND.equals(i.getAction())){
            CharSequence s=i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if(s!=null)draft.setText(s.toString());
        }
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);receive(i);}
    @Override protected void onResume(){super.onResume();update.run();}
    @Override protected void onPause(){main.removeCallbacks(update);super.onPause();}
    @Override protected void onActivityResult(int n,int result,Intent data){
        super.onActivityResult(n,result,data);
        if(n==1 && result==RESULT_OK && data!=null)
            startForegroundService(new Intent(this,Mirror.class).putExtra("grant",data));
    }
}