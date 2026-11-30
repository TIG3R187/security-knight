import { mkdir, readFile, writeFile } from "node:fs/promises";
const target = new URL("../docs/assets/", import.meta.url); await mkdir(target, { recursive: true });
const logo = (await readFile(new URL("../security knight icon.png", import.meta.url))).toString("base64");
await writeFile(new URL("hero.svg", target), `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="440" viewBox="0 0 1280 440" role="img" aria-label="Security Knight. Your servers. Your watch. Open source, local first, MIT."><defs><pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#253139" stroke-width=".6"/></pattern><clipPath id="c"><rect x="914" y="92" width="240" height="240" rx="40"/></clipPath></defs><rect width="1280" height="440" rx="18" fill="#10151a"/><rect width="1280" height="440" rx="18" fill="url(#g)"/><g font-family="Arial,sans-serif"><text x="62" y="62" fill="#a0aeb6" font-size="13" letter-spacing="3">SECURITY KNIGHT / OPEN SOURCE</text><text x="58" y="174" fill="#f0f1e9" font-size="82" font-weight="600" letter-spacing="-5">Your servers.</text><text x="58" y="264" fill="#c3f871" font-size="82" font-family="Georgia,serif" font-style="italic" letter-spacing="-4">Your watch.</text><text x="62" y="318" fill="#a0aeb6" font-size="19">Readable incidents. Your own alerts. Data that stays with you.</text><text x="62" y="382" fill="#c3f871" font-size="12" font-family="monospace" letter-spacing="2">LOCAL SQLITE   +   DISCORD   +   TELEGRAM   +   MIT</text></g><circle cx="1034" cy="212" r="179" fill="none" stroke="#485b3d" stroke-dasharray="5 8"/><circle cx="1034" cy="212" r="149" fill="none" stroke="#79adc730"/><image href="data:image/png;base64,${logo}" x="914" y="92" width="240" height="240" preserveAspectRatio="xMidYMid slice" clip-path="url(#c)"/><text x="957" y="392" fill="#79adc7" font-family="monospace" font-size="12">[ SMALL AGENT. CLEAR SIGNAL. ]</text></svg>`);

// Dependency-free indexed GIF encoder. Literal LZW blocks deliberately reset before code-width changes.
// The original logo is embedded unchanged above; the animation is drawn from code, not edited imagery.
const glyphs = {
  A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,15],H:[17,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
  0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,1,14],
  ".":[0,0,0,0,0,12,12],":":[0,12,12,0,12,12,0],"/": [1,1,2,4,8,16,16],"-": [0,0,0,31,0,0,0],"_": [0,0,0,0,0,0,31],"+": [0,4,4,31,4,4,0],">": [16,8,4,2,4,8,16],"[": [14,8,8,8,8,8,14],"]": [14,2,2,2,2,2,14]
};
const width = 960, height = 288;
const palette = ["10151a","171f26","303e47","a2afb7","f0f1e9","c3f871","79adc7","f0ac85","304230","23323c","576b4c","273943","20292f","151c22","72868f","c5d1d5"];
const chunks = [Buffer.from("GIF89a"), Buffer.from([width&255,width>>8,height&255,height>>8,0xf3,0,0]), Buffer.from(palette.flatMap(hex => [0,2,4].map(i => parseInt(hex.slice(i,i+2),16)))), Buffer.from([33,255,11]), Buffer.from("NETSCAPE2.0"), Buffer.from([3,1,0,0,0])];
for (let frame = 0; frame < 16; frame++) {
  const pixels = new Uint8Array(width * height);
  const rect = (x,y,w,h,color) => { for(let yy=Math.max(0,y);yy<Math.min(height,y+h);yy++) { for(let xx=Math.max(0,x);xx<Math.min(width,x+w);xx++) { pixels[yy*width+xx]=color; } } };
  const text = (value,x,y,color=4,scale=2) => { for(const char of value.toUpperCase()) { const rows=glyphs[char]||[0,0,0,0,0,0,0]; for(let yy=0;yy<7;yy++) { for(let xx=0;xx<5;xx++) { if(rows[yy]&(1<<(4-xx))) { rect(x+xx*scale,y+yy*scale,scale,scale,color); } } } x+=6*scale; } };
  rect(0,0,width,1,2); rect(0,height-1,width,1,2); rect(0,0,1,height,2); rect(width-1,0,1,height,2);
  rect(24,20,912,36,1); text("SECURITY KNIGHT / ILLUSTRATIVE DEMO",42,31,3,2); text("LOCAL FIRST",776,32,5,1);
  rect(24,73,510,151,13); rect(554,73,382,151,1); text("YOUR LINUX HOST",42,88,6,1); text("YOUR ALERT CHANNEL",574,88,6,1);
  const lines = ["> AGENT CONNECTED","> AUTHLOG: 5 FAILED SSH LOGINS","> INCIDENT SAVED TO SQLITE","> REPEATS GROUPED INTO 1 INCIDENT","> ALERT READY FOR DELIVERY"];
  const visible = Math.min(lines.length, 1 + Math.floor(frame/2));
  lines.slice(0,visible).forEach((line,index)=>text(line,42,111+index*20,index===visible-1?5:3,1));
  if(frame<8 && frame%2===0) { rect(42,111+visible*20,8,2,5); }
  if(frame>=7) { text(frame<11?"DISCORD":"TELEGRAM",574,110,5,2); text("SECURITY KNIGHT",574,140,4,1); text("REPEATED SSH LOGINS DETECTED.",574,161,3,1); text("REVIEW THE EVIDENCE.",574,179,3,1); text("MONITORING. NO FIREWALL CHANGE.",574,204,6,1); }
  const stages=["COLLECT","UNDERSTAND","DELIVER"];
  stages.forEach((stage,index)=>{const active=Math.min(2,Math.floor(frame/5))===index;rect(24+index*310,244,290,25,active?8:1);text(stage,44+index*310,252,active?5:3,1);});
  let accumulator=0,bits=0;const bytes=[];
  const emit=code=>{accumulator|=code<<bits;bits+=5;while(bits>=8){bytes.push(accumulator&255);accumulator>>>=8;bits-=8;}};
  emit(16);for(let index=0;index<pixels.length;index++){if(index>0&&index%12===0){emit(16);}emit(pixels[index]);}emit(17);if(bits){bytes.push(accumulator&255);}
  const delay=frame===15?160:22;
  chunks.push(Buffer.from([33,249,4,0,delay&255,delay>>8,0,0]),Buffer.from([44,0,0,0,0,width&255,width>>8,height&255,height>>8,0,4]));
  for(let offset=0;offset<bytes.length;offset+=255){const part=bytes.slice(offset,offset+255);chunks.push(Buffer.from([part.length]),Buffer.from(part));}chunks.push(Buffer.from([0]));
}
chunks.push(Buffer.from([59]));await writeFile(new URL("workflow.gif",target),Buffer.concat(chunks));
console.log("Generated docs/assets/hero.svg and animated docs/assets/workflow.gif from code.");
