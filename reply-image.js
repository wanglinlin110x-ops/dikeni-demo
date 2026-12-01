// Draw laid-out reply content with native canvas primitives. No SVG/foreignObject screenshots.
window.DemoReplyImage={
  async render(paper,{width,height,scale}){
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(width*scale));canvas.height=Math.max(1,Math.floor(height*scale));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('图片生成失败，请重试');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.scale(scale,scale);
    const origin=paper.getBoundingClientRect(),ratio=width/origin.width;
    const box=rect=>({x:(rect.left-origin.left)*ratio,y:(rect.top-origin.top)*ratio,w:rect.width*ratio,h:rect.height*ratio});
    const visible=color=>color&&color!=='transparent'&&!/rgba\([^)]*,\s*0\s*\)$/.test(color);
    const rounded=(r,radius)=>{const n=Math.min(radius,r.w/2,r.h/2);ctx.beginPath();ctx.moveTo(r.x+n,r.y);ctx.arcTo(r.x+r.w,r.y,r.x+r.w,r.y+r.h,n);ctx.arcTo(r.x+r.w,r.y+r.h,r.x,r.y+r.h,n);ctx.arcTo(r.x,r.y+r.h,r.x,r.y,n);ctx.arcTo(r.x,r.y,r.x+r.w,r.y,n);ctx.closePath()};
    function textNode(text,style){
      if(!text.textContent.trim())return;ctx.fillStyle=style.color;ctx.font=`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;ctx.textBaseline='alphabetic';
      const range=document.createRange(),size=parseFloat(style.fontSize);let offset=0,line=null;
      const flush=()=>{if(!line)return;ctx.fillText(line.text,line.x,line.y+(line.h-size)/2+size*.86);line=null};
      for(const char of text.textContent){range.setStart(text,offset);offset+=char.length;range.setEnd(text,offset);const rect=range.getBoundingClientRect();if(!rect.width||!rect.height)continue;
        const r=box(rect),value=/\s/.test(char)?' ':char;if(line&&Math.abs(line.y-r.y)<1&&Math.abs(line.end-r.x)<2){line.text+=value;line.end=r.x+r.w}else{flush();line={text:value,x:r.x,y:r.y,h:r.h,end:r.x+r.w}}}
      flush();range.detach();
    }
    function paint(element){
      const style=getComputedStyle(element);if(style.display==='none'||style.visibility==='hidden'||parseFloat(style.opacity)===0)return;
      const r=box(element.getBoundingClientRect());ctx.save();ctx.globalAlpha*=parseFloat(style.opacity)||1;
      if(visible(style.backgroundColor)&&r.w&&r.h){ctx.fillStyle=style.backgroundColor;rounded(r,parseFloat(style.borderTopLeftRadius)||0);ctx.fill()}
      for(const edge of ['Top','Right','Bottom','Left']){const border=parseFloat(style['border'+edge+'Width']);if(!border||!visible(style['border'+edge+'Color'])||style['border'+edge+'Style']==='none')continue;ctx.fillStyle=style['border'+edge+'Color'];
        if(edge==='Top')ctx.fillRect(r.x,r.y,r.w,border);if(edge==='Bottom')ctx.fillRect(r.x,r.y+r.h-border,r.w,border);if(edge==='Left')ctx.fillRect(r.x,r.y,border,r.h);if(edge==='Right')ctx.fillRect(r.x+r.w-border,r.y,border,r.h)}
      if(element.tagName==='IMG'){
        // WebKit considers some SVG image draws unsafe for later PNG export. Use a vector/text symbol instead.
        if(/\.svg(?:[?#]|$)/i.test(element.currentSrc||element.src)){ctx.strokeStyle='#aaa';ctx.lineWidth=1.5;ctx.strokeRect(r.x+2,r.y+2,Math.max(0,r.w-4),Math.max(0,r.h-4));if(r.w>=32){ctx.font='14px Arial';ctx.fillStyle='#888';ctx.textAlign='center';ctx.fillText(element.closest('.chat-artifact-file')?'PDF':'i',r.x+r.w/2,r.y+r.h*.65);ctx.textAlign='start'}}
        else if(element.complete&&element.naturalWidth){ctx.save();rounded(r,parseFloat(style.borderTopLeftRadius)||0);ctx.clip();ctx.drawImage(element,r.x,r.y,r.w,r.h);ctx.restore()}
      }else{
        if(element.tagName==='LI'&&style.listStyleType!=='none'){const list=element.parentElement,items=[...list.children].filter(child=>child.tagName==='LI'),marker=list.tagName==='OL'?`${Number(list.start||1)+items.indexOf(element)}.`:'•';ctx.fillStyle=style.color;ctx.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;ctx.fillText(marker,r.x-parseFloat(style.fontSize)*.9,r.y+parseFloat(style.fontSize)*1.12)}
        for(const child of element.childNodes){if(child.nodeType===Node.TEXT_NODE)textNode(child,style);else if(child.nodeType===Node.ELEMENT_NODE)paint(child)}
      }
      ctx.restore();
    }
    paint(paper);return canvas;
  }
};
