export type Sheet='people'|'items'|'buildings'|'nature'|'room'|'mine'
export type Box=[number,number,number,number]
export const sheets:Record<Sheet,{size:[number,number],boxes:Box[]}>={
 room:{size:[1448,1086],boxes:[[0,0,1448,1086]]},
 mine:{size:[1448,1086],boxes:[[0,0,1448,1086]]},
 buildings:{size:[1536,1024],boxes:[[28,9,452,478],[531,12,456,456],[1030,34,486,438],[10,536,477,466],[578,517,368,489],[1017,535,508,465]]},
 nature:{size:[1536,1024],boxes:[[41,10,363,331],[449,8,279,333],[771,16,345,325],[1142,9,357,332],[49,384,329,245],[414,381,331,247],[775,384,338,244],[1166,358,310,275],[45,664,330,348],[444,671,273,330],[810,668,247,333],[1138,713,355,273]]},
 people:{size:[1254,1254],boxes:Array.from({length:16},(_,i)=>[i%4*313+24,Math.floor(i/4)*314,269,311] as Box)},
 items:{size:[1254,1254],boxes:[
 [15,20,220,231],[245,35,257,210],[518,23,210,226],[747,24,240,223],[995,20,247,227],
 [11,263,220,239],[252,279,245,224],[503,264,237,239],[748,265,236,239],[995,277,251,226],
 [3,527,245,221],[255,540,236,202],[500,515,233,232],[738,532,241,216],[1001,521,248,224],
 [14,759,194,231],[232,766,256,210],[500,758,228,232],[743,751,215,231],[986,750,266,232],
 [0,990,225,245],[228,1005,262,229],[493,1001,256,232],[761,1039,205,187],[970,989,284,245]
 ]}
}
export const iconIndex=(i:number)=>i<25?i:[15,13,16,1,29,17,12,32,33,16][i-25]??23
export function sprite(i:number):[Sheet,number]{
 if(i===29)return ['nature',10]
 if(i===32)return ['nature',6]
 if(i===33)return ['nature',7]
 return ['items',iconIndex(i)]
}
export function iconStyle(sheet:Sheet,index:number){
 const {size:[w,h],boxes}=sheets[sheet]
 const [x,y,bw,bh]=boxes[index]
 return {backgroundImage:'url(/valley/'+sheet+'.webp)',backgroundSize:w/bw*100+'% '+h/bh*100+'%',backgroundPosition:x/(w-bw)*100+'% '+y/(h-bh)*100+'%',aspectRatio:String(bw/bh)}
}
