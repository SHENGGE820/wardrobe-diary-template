// Runs Codex image jobs from a JSON list, a few at a time.
//   node gen.mjs <jobs.json> [concurrency=3]
// Each job: {out, prompt, images:[...]}; paths relative to this folder.
// A job whose output already exists is skipped. Failed jobs are retried once.
import {spawn} from 'node:child_process';
import {readFile,writeFile,stat,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const here=dirname(fileURLToPath(import.meta.url));
const [list,limitArg]=process.argv.slice(2);
const jobs=JSON.parse(await readFile(resolve(here,list),'utf8'));
const limit=Number(limitArg)||3;
const exists=async p=>{try{await stat(p);return true;}catch{return false;}};

async function valid(path,size=[1024,1536]){
  try{const m=await sharp(path).metadata();return Math.abs(m.width/m.height-size[0]/size[1])<.02&&m.width>=size[0]*.6;}catch{return false;}
}
function run(job,attempt){
  return new Promise(done=>{
    const out=resolve(here,job.out).replaceAll('\\','/');
    const prompt=job.prompt.replaceAll('{OUT}',out).replaceAll('{DIR}',here.replaceAll('\\','/'));
    const args=['exec','--skip-git-repo-check','-s','workspace-write','-C',here,...job.images.flatMap(i=>['-i',i]),'-'];
    const child=spawn(process.platform==='win32'?'codex.cmd':'codex',args,{cwd:here,shell:process.platform==='win32'});
    let log='';
    child.stdout.on('data',d=>log+=d);child.stderr.on('data',d=>log+=d);
    child.stdin.end(prompt);
    const timer=setTimeout(()=>child.kill(),12*60*1000);
    child.on('close',async()=>{
      clearTimeout(timer);
      await mkdir(resolve(here,'raw/logs'),{recursive:true});
      await writeFile(resolve(here,'raw/logs',job.out.replace(/[\\/]/g,'_')+'.'+attempt+'.log'),log);
      done(log);
    });
  });
}
let next=0,ok=0,failed=[];
async function worker(){
  while(next<jobs.length){
    const job=jobs[next++],path=resolve(here,job.out);
    if(await valid(path,job.size)){ok++;continue;}
    await mkdir(dirname(path),{recursive:true});
    let good=false;
    for(let attempt=1;attempt<=2&&!good;attempt++){
      const log=await run(job,attempt);
      good=await valid(path,job.size);
      if(!good&&/usage limit|rate limit|quota/i.test(log)){console.log('QUOTA',job.out);failed.push(job.out);return;}
    }
    if(good){ok++;console.log('DONE',job.out);}else{failed.push(job.out);console.log('FAIL',job.out);}
  }
}
await Promise.all(Array.from({length:limit},worker));
console.log('SUMMARY ok',ok,'failed',failed.length,failed.join(' '));
