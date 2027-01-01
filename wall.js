import { PNG } from 'pngjs'

// Bake a repeating tile once at build time. Repainting a live SVG
// turbulence filter behind the glass is expensive on WebKit.
export function panelTexture(){
  const width=320, height=384
  const image=new PNG({width,height})
  let seed=1084
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2147483648)-1
  const mix=(a,b,t)=>a+(b-a)*t*t*(3-2*t)
  function grain(w,h){
    const samples=Array.from({length:w*h},random)
    const read=(i,j)=>samples[(i%w)+(j%h)*w]
    return (x,y)=>{
      const u=x*w/width,v=y*h/height,i=Math.floor(u),j=Math.floor(v)
      return mix(mix(read(i,j),read(i+1,j),u-i),mix(read(i,j+1),read(i+1,j+1),u-i),v-j)
    }
  }
  const broad=grain(15,2),fine=grain(58,5),fibre=grain(125,12),warp=grain(6,2)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=(x+width+warp(x,y)*2.3)%width
    const shade=11*broad(u,y)+13*fine(u,y)+7*fibre(u,y)+3*random()
    const edge=x%(width/4),t=y/height
    const wood=[138+shade,98+shade*.83,70+shade*.63]
    const tint=t<.35?[255,210,164]:[27,14,10]
    const opacity=t<.35?.1*(1-t/.35):.35*(t-.35)/.65
    const i=4*(y*width+x)
    for(let c=0;c<3;c++){
      let value=wood[c]
      if(edge<2)value=[51,31,23][c]
      else if(edge===2)value=.6*value+.4*[255,223,182][c]
      else if(edge>74)value=mix(value,[58,35,27][c],(edge-74)/6)
      image.data[i+c]=value+(tint[c]-value)*opacity
    }
    image.data[i+3]=255
  }
  return PNG.sync.write(image,{colorType:2})
}
