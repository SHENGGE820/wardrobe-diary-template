// Runs job lists in order across Codex quota windows.
//   node run-all.mjs jobs-a.json jobs-b.json ...
// Each list goes through gen.mjs; when a run stops on the usage limit, waits
// until the reset time named in the newest log (plus 3 minutes) and retries.
// Stops after a list fails three times for reasons other than the quota.
import {spawnSync} from 'node:child_process';
import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const here=dirname(fileURLToPath(import.meta.url));
const lists=process.argv.slice(2);
const pending=list=>JSON.parse(readFileSync(resolve(here,list),'utf8')).filter(j=>!existsSync(resolve(here,j.out))).length;
const months={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
function resetTime(){
  const dir=resolve(here,'raw/logs');
  const logs=readdirSync(dir).map(f=>resolve(dir,f)).sort((a,b)=>statSync(b).mtimeMs-statSync(a).mtimeMs).slice(0,6);
  for(const log of logs){
    const m=readFileSync(log,'utf8').match(/try again at (\w{3})\w* (\d+)\w*, (\d{4}) (\d+):(\d+) (AM|PM)/);
    if(m)return new Date(+m[3],months[m[1]],+m[2],(+m[4]%12)+(m[6]==='PM'?12:0),+m[5]).getTime();
  }
  return Date.now()+60*60e3;
}
const stamp=()=>new Date().toLocaleString('zh-TW',{hour12:false});
for(const list of lists){
  let other=0;
  while(pending(list)){
    console.log(stamp(),'RUN',list,'pending',pending(list));
    const run=spawnSync(process.execPath,[resolve(here,'gen.mjs'),list,'3'],{cwd:here,encoding:'utf8'});
    const out=run.stdout+run.stderr;console.log(out.trim().split('\n').slice(-3).join('\n'));
    if(!pending(list))break;
    if(/QUOTA/.test(out)){
      const wait=Math.max(resetTime()+3*60e3-Date.now(),5*60e3);
      console.log(stamp(),'WAIT',Math.round(wait/60e3),'min');
      await new Promise(r=>setTimeout(r,wait));
    }else if(++other>=3){console.log(stamp(),'GIVE UP',list);break;}
  }
  console.log(stamp(),'DONE',list,'pending',pending(list));
}
