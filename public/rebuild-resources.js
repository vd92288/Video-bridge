// One job owns its scratch canvas and codec resources. Cancel immediately when
// asked, but do not release the backing canvas until any pending encoder
// cancellation has settled. The separately encoded Blob is unaffected.
export function rebuildResources(canvas){
 const inputs=new Set(),disposed=new Set();
 let output=null,cancellation=null,ownsCanvas=false,settlement=null;
 function disposeInputs(){
  for(const input of inputs)if(!disposed.has(input)){disposed.add(input);try{input.dispose();}catch{}}
 }
 function cancelOutput(){
  if(!output||output.state==='finalized'||cancellation)return;
  // cancel() also handles a pending start or in-flight finalize in Mediabunny.
  try{cancellation=Promise.resolve(output.cancel()).catch(()=>{});}
  catch{cancellation=Promise.resolve();}
 }
 function interrupt(){disposeInputs();cancelOutput();}
 return {
  input(value){inputs.add(value);return value;},
  output(value){output=value;return value;},
  canvas(width,height){ownsCanvas=true;canvas.width=width;canvas.height=height;},
  interrupt,
  settle(){
   if(settlement)return settlement;
   settlement=(async()=>{interrupt();if(cancellation)await cancellation;
    if(ownsCanvas){canvas.width=1;canvas.height=1;}
   })();
   return settlement;
  }
 };
}
