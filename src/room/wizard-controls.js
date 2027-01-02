// F: original fantasy studio lighting profiles and explicit prop controls.
import {SEATS} from './themes.js';
const base=SEATS.wizard;
export const WIZARD_PRESETS={original:'벽난로와 달빛',moon:'푸른 달빛',amber:'따뜻한 촛불',spell:'보라색 마법',studio:'방송용 얼굴 조명'};
const variants={
  moon:{hemi:['#a5bfff','#202445',.65],key:['#c9d8ff',.85],fire:['#ff8b45',2.5],moon:['#a7c7ff',6.4],candle:['#ffc480',.65],rim:['#8daaff',1.5]},
  amber:{hemi:['#ffe0b0','#61402d',.65],key:['#fff0d5',1],fire:['#ff9a45',8],moon:['#c7ad91',1.8],candle:['#ffbf69',3],rim:['#ffb661',1.8]},
  spell:{hemi:['#d4afff','#382450',.65],key:['#e4d1ff',.9],fire:['#e89aff',3.8],moon:['#907aff',4.5],candle:['#c59dff',2],rim:['#ac70ff',2]},
  studio:{hemi:['#f3ebff','#6b5750',1.0],key:['#fff5e6',2.2],fire:['#ff954b',4],moon:['#bacdff',2.8],candle:['#ffcb95',1.25],rim:['#c8b5ff',1.3]}
};
export function createWizardControls(){
  let preset='original',candles=true,books=true,orb=false;
  return {state:()=>({preset,candles,books,orb}),lighting:()=>variants[preset]||base,
    setPreset(id){if(!Object.hasOwn(WIZARD_PRESETS,id))return false;const changed=id!==preset;preset=id;return changed;},
    toggle(id){if(id==='candles')candles=!candles;else if(id==='books')books=!books;else if(id==='orb')orb=!orb;else return false;return true;},
    reset(){preset='original';candles=books=true;orb=false;}
  };
}
