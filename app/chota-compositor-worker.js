/* One complete five-sheet outfit per change, off the UI thread. Preview models
   use their own worker, so trying clothes cannot cancel the equipped outfit. */
'use strict';
const dimensions={base:[6,4],directional:[5,4],contextual:[4,4],room:[4,1],talk:[3,1]};let latestSequence=0;
self.onmessage=async({data})=>{
  const{sequence,anatomy,bare,foreground,coatForeground,layers,flip}=data||{};latestSequence=sequence;
  try{
    if(!Number.isSafeInteger(sequence)||!anatomy||!bare||!foreground||!Array.isArray(layers))throw new Error('Invalid outfit composition.');
    const slots=new Set(layers.map(layer=>layer.slot)),results=[];
    // A second, scaleX(-1)-ready set only when a worn garment has a printed mark.
    const passes=flip&&layers.some(layer=>layer.flipAtlases)?['','flip-']:[''];
    for(const pass of passes)for(const[sheet,[cols,rows]]of Object.entries(dimensions)){
      const canvas=new OffscreenCanvas(cols*256,rows*256),ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable.');ctx.imageSmoothingEnabled=false;
      const draw=async(url,allow128=false)=>{
        if(sequence!==latestSequence)return false;
        const response=await fetch(url,{credentials:'same-origin'});if(!response.ok)throw new Error(`Missing ${sheet} outfit image: ${url}`);
        const bitmap=await createImageBitmap(await response.blob());
        try{if(sequence!==latestSequence)return false;const full=bitmap.width===canvas.width&&bitmap.height===canvas.height,half=allow128&&bitmap.width===cols*128&&bitmap.height===rows*128;if(!full&&!half)throw new Error(`Atlas grid mismatch: ${url}`);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return true;}finally{bitmap.close();}
      };
      const integrated=layers.find(layer=>layer.slot==='outerwear'&&layer.fitRevision===8);
      if(integrated){
        // This illustration already owns head, neck, complete sleeves, paws
        // and tail. Only the removable lower rig is drawn beneath it. Drawing
        // legacy anatomy/foreground or a shirt here reintroduces old faces,
        // exposed forearms and white seams at the neck.
        for(const slot of ['bottomwear','footwear']){
          const selected=layers.filter(layer=>layer.slot===slot);
          if(!selected.length){if(!await draw(bare[slot][sheet]))return;}
          else for(const layer of selected)if(!await draw((pass&&layer.flipAtlases?layer.flipAtlases:layer.atlases)[sheet],true))return;
        }
        if(!await draw((pass&&integrated.flipAtlases?integrated.flipAtlases:integrated.atlases)[sheet]))return;
        for(const layer of layers.filter(layer=>layer.slot==='careerAccessory'))if(!await draw(layer.atlases[sheet],true))return;
        results.push({sheet:pass+sheet,blob:await canvas.convertToBlob({type:'image/png'})});
        if(sequence!==latestSequence)return;
        continue;
      }
      // Bare parts exist only for unoccupied slots. Anatomy contains no baked
      // clothes, and all original garments follow the exact same layer contract.
      for(const slot of ['bottomwear','footwear','topwear'])if(!slots.has(slot))if(!await draw(bare[slot][sheet]))return;
      if(!await draw(anatomy[sheet]))return;
      for(const slot of ['bottomwear','footwear','topwear','outerwear'])for(const layer of layers.filter(layer=>layer.slot===slot))if(!await draw((pass&&layer.flipAtlases?layer.flipAtlases:layer.atlases)[sheet],true))return;
      // Bare paws sit in front of trouser hems, just like the source hands.
      if(!slots.has('footwear'))if(!await draw(bare.footwear[sheet]))return;
      // A coat's sleeves cover the forearm of a raised arm; its foreground keeps head and paws only.
      const coat=layers.some(layer=>layer.slot==='outerwear');
      if(coat||layers.some(layer=>layer.type==='atlas'))if(!await draw((coat&&coatForeground?coatForeground:foreground)[sheet]))return;
      for(const layer of layers.filter(layer=>layer.slot==='careerAccessory'))if(!await draw(layer.atlases[sheet],true))return;
      results.push({sheet:pass+sheet,blob:await canvas.convertToBlob({type:'image/png'})});if(sequence!==latestSequence)return;
    }
    if(sequence===latestSequence)self.postMessage({sequence,results});
  }catch(error){if(sequence===latestSequence)self.postMessage({sequence,error:error.message||'Outfit composition failed.'});}
};
