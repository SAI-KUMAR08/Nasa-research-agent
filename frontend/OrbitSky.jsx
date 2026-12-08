import './orbit-sky.css';
import React from 'react';
import AccretionDisk from './AccretionDisk';

function fraction(i, seed) {
  const value = Math.sin(i * 19.71 + seed * 47.17) * 43157.19;
  return value - Math.floor(value);
}
const stars = Array.from({length: 64}, (_, i) => ({
  left: fraction(i, 1)*100 + '%', top: fraction(i, 2)*100 + '%',
  '--period': (2.2 + fraction(i, 3)*3.5) + 's',
  animationDelay: -fraction(i, 4)*8 + 's'
}));

export default function OrbitSky() {
  return <>
    <div aria-hidden="true" className="orbit-sky">
      <div className="art distant-sky"/><div className="art black-hole-art"><AccretionDisk/></div><div className="stars"/>
      {stars.map((style,i)=><i className={'sky-star' + (i%7===0?' flare':'')} key={i} style={style}/>)}
      {[0,1,2].map(i=><div key={i} className={'rock-path path-'+i}><svg viewBox="1370 714 230 160" className="sky-rock">
        <defs><clipPath id={'asteroid-cut-'+i}><path d="M1380 812 Q1385 776 1420 758 L1450 741 1491 732 1524 719 1556 727 1582 745 1598 769 1596 805 1578 838 1544 860 1501 871 1458 866 1419 854 1395 836Z"/></clipPath></defs>
        <image href="/space.jpg" width="1600" height="900" clipPath={'url(#asteroid-cut-'+i+')'}/>
      </svg></div>)}
    </div>
  </>;
}
