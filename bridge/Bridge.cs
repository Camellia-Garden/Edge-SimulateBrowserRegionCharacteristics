using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32;

// Edge native messaging host. The extension supplies no paths, URLs or node names.
class Bridge {
    static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static string Line(Stream s) {
        var b=new StringBuilder();
        for (int i=0; i<8192; i++) {
            int c=s.ReadByte();
            if(c<0) throw new EndOfStreamException();
            if(c==10) return b.ToString().TrimEnd('\r');
            b.Append((char)c);
        }
        throw new InvalidDataException();
    }
    static void CopyPart(Stream s, MemoryStream output, int size) {
        if(size<0 || size+output.Length>1048576) throw new InvalidDataException();
        byte[] buf=new byte[8192];
        while(size>0) {
            int n=s.Read(buf,0,Math.Min(size,buf.Length));
            if(n==0) throw new EndOfStreamException();
            output.Write(buf,0,n);
            size-=n;
        }
    }
    static Dictionary<string,object> Get(string path) {
        using(var pipe=new NamedPipeClientStream(".", "verge-mihomo", PipeDirection.InOut,
                 PipeOptions.None, System.Security.Principal.TokenImpersonationLevel.Identification)) {
            pipe.Connect(650);
            byte[] req=Encoding.ASCII.GetBytes("GET "+path+" HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n");
            pipe.Write(req,0,req.Length);
            using(var s=new BufferedStream(pipe,8192)) {
                if(!Line(s).Contains(" 200 ")) throw new InvalidDataException();
                int size=-1;
                bool chunks=false;
                for(int i=0;i<100;i++) {
                    string h=Line(s).ToLowerInvariant();
                    if(h.Length==0)break;
                    if(h.StartsWith("content-length:")) size=int.Parse(h.Substring(15));
                    if(h.StartsWith("transfer-encoding:") && h.Contains("chunked"))chunks=true;
                }
                var body=new MemoryStream();
                if(!chunks) CopyPart(s,body,size);
                else for(;;) {
                    int n=Convert.ToInt32(Line(s).Split(';')[0],16);
                    if(n==0)break;
                    CopyPart(s,body,n);
                    if(Line(s)!="")throw new InvalidDataException();
                }
                return Json.Deserialize<Dictionary<string,object>>(Utf8.GetString(body.ToArray()));
            }
        }
    }
    static string Rule() {
        string file=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
            "io.github.clash-verge-rev.clash-verge-rev","clash-verge.yaml");
        foreach(string line in File.ReadLines(file,Encoding.UTF8)) {
            var m=Regex.Match(line,@"^\s*-\s*['""]?DOMAIN(?:-SUFFIX)?,chatgpt\.com,([^,]+)",RegexOptions.IgnoreCase);
            if(m.Success) return m.Groups[1].Value.Trim().TrimEnd('\'','"');
        }
        return null;
    }
    static object ReadNode() {
        var cfg=Get("/configs");
        string mode=Convert.ToString(cfg["mode"]).ToLowerInvariant();
        object tun;
        bool useTun=cfg.TryGetValue("tun",out tun) && tun is Dictionary<string,object>
            && Object.Equals(((Dictionary<string,object>)tun)["enable"],true);
        if(!useTun) {
            const string key=@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings";
            string server=Convert.ToString(Registry.GetValue(key,"ProxyServer",""));
            if(!Object.Equals(Registry.GetValue(key,"ProxyEnable",0),1) ||
               !(server=="127.0.0.1:"+cfg["mixed-port"] || server=="localhost:"+cfg["mixed-port"]))
                return new {error="proxy"};
        }
        string name=mode=="global"?"GLOBAL":mode=="rule"?Rule():null;
        var seen=new HashSet<string>();
        for(int depth=0;depth<12;depth++) {
            if(String.IsNullOrEmpty(name)||name=="DIRECT"||name=="REJECT"||!seen.Add(name))
                return new {error="rule"};
            var info=Get("/proxies/"+Uri.EscapeDataString(name));
            if(info.ContainsKey("now")) {name=Convert.ToString(info["now"]);continue;}
            if(info.ContainsKey("all") || !info.ContainsKey("name") || (string)info["name"]!=name)
                return new {error="rule"};
            // Return only a region code and, when present, a US zone hint.
            string code="";
            if(name.Contains("台湾") || name.Contains("台灣"))code="TW";
            else if(name.StartsWith("🇭🇰") || name.Contains("香港"))code="HK";
            else if(name.Contains("澳门") || name.Contains("澳門"))code="MO";
            else if(name.Length>=4 && Char.IsSurrogatePair(name,0) && Char.IsSurrogatePair(name,2)){
                for(int pos=0;pos<4;pos+=2) {
                    int n=Char.ConvertToUtf32(name,pos)-0x1f1e6;
                    if(n<0 || n>25)return new {error="unknown"};
                    code+=(char)('A'+n);
                }
            } else {
                string[] map={"JP:日本|东京|大阪|Japan","US:美国|美國|美西|美东|美中|USA|United States","SG:狮城|新加坡|Singapore","KR:韩国|首尔|Korea","GB:英国|伦敦|London","CA:加拿大|Toronto","DE:德国|Germany","AU:澳大利亚|悉尼|Australia","FR:法国|France","MY:马来西亚|Malaysia"};
                foreach(string item in map)if(Regex.IsMatch(name,item.Substring(3),RegexOptions.IgnoreCase)){code=item.Substring(0,2);break;}
            }
            if(code=="")return new {error="unknown"};
            string zone="";
            if(code=="US") {
                string[] hints={@"E:纽约|美东|波士顿|迈阿密|弗吉尼亚|华盛顿特区|New York|Boston|Miami|Virginia|Eastern|\b(NYC|EST|EDT|IAD)\b",
                    @"C:芝加哥|美中|达拉斯|休斯敦|休斯顿|Chicago|Dallas|Houston|Central|\b(DFW|ORD|CST|CDT)\b",
                    @"M:丹佛|山区|盐湖城|Denver|Salt Lake|Mountain|\b(MST|MDT|DEN)\b",
                    @"P:美西|洛杉矶|西雅图|硅谷|圣何塞|旧金山|加州|Los Angeles|Seattle|San Jose|San Francisco|Pacific|\b(LAX|SJC|SFO|PST|PDT)\b"};
                foreach(string h in hints)if(Regex.IsMatch(name,h.Substring(2),RegexOptions.IgnoreCase)){zone=h.Substring(0,1);break;}
            }
            return new {code=code,zone=zone};
        }
        return new {error="rule"};
    }
    static int Main(string[] args) {
        bool test=args.Length==1 && args[0]=="--check";
        if(!test && (args.Length==0 || args[0]!="chrome-extension://ogoponlicjdmjlbnplfdcbccibajennn/"))return 1;
        try {
            var input=new BinaryReader(Console.OpenStandardInput());
            var output=new BinaryWriter(Console.OpenStandardOutput());
            do {
                if(!test) {
                    int n=input.ReadInt32();
                    if(n<1 || n>128 || Utf8.GetString(input.ReadBytes(n))!="\"region\"")return 1;
                }
                object result=new {error="clash"};
                bool timeout=false;
                try {
                    var task=Task.Factory.StartNew<object>(ReadNode);
                    if(task.Wait(3500))result=task.Result;
                    else timeout=true;
                } catch(Exception) {}
                string json=Json.Serialize(result);
                if(test) {Console.WriteLine(json);return json.Contains("error")?2:0;}
                byte[] bytes=Utf8.GetBytes(json);
                output.Write(bytes.Length);output.Write(bytes);output.Flush();
                if(timeout)break;
            }while(true);
        }catch(IOException){}
        return 0;
    }
}
