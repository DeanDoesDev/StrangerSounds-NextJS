import {readFileSync,writeFileSync,mkdirSync,lstatSync} from "node:fs";
import {resolve,dirname} from "node:path";
const edits=JSON.parse(readFileSync(new URL("./changes.json",import.meta.url),"utf8"));
const plan=[];
for(const [file,rules] of Object.entries(edits)){
 if(!/^(app|db)\/[a-zA-Z0-9/]+\.tsx?$/.test(file)||!lstatSync(file).isFile())throw Error("Unexpected source path");
 const original=readFileSync(file,"utf8");
 const lines=original.replaceAll("\r\n","\n");
 let value=lines;
 for(const [from,to,count] of rules){
   if(!value.includes(from) && (!to || value.includes(to))) continue;
   if(to.includes(from) && value.includes(to)) continue;
   if(value.split(from).length-1!==count)throw Error("Your version differs in "+file+". No changes made. Send the file for a custom merge.");
   value=value.replaceAll(from,()=>to);
 }
 if(value!==lines)plan.push({file,original,value:original.includes("\r\n")?value.replaceAll("\n","\r\n"):value});
}
if(!plan.length){console.log("Already installed."); process.exit(0)}
for (const item of plan)console.log(item.file);
if(process.argv[2]!=="--apply"){console.log("Preview only. Add --apply to install.");process.exit(0)}
const dir=resolve("..","Before-Oddband-editor-"+Date.now());
for(const {file,original} of plan){
 const path=resolve(dir,file);
 mkdirSync(dirname(path),{recursive:true});
 writeFileSync(path,original,{flag:"wx"});
}
console.log("Originals saved to",dir);
for(const {file,value} of plan)writeFileSync(file,value);
console.log("Editor fixes installed. Restart your dev server.");
