import React, { useRef, useState, useEffect } from 'react';
import { IconChevronLeft, IconChevronRight } from './Icons';

export function Carousel({ children, itemClass = 'carousel__item' }: { children: React.ReactNode; itemClass?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scrollBy = (dir: number) => {
    const el = ref.current;
    if (!el) return;
    const w = el.clientWidth * 0.9;
    el.scrollBy({ left: dir * w, behavior: 'smooth' });
  };
  return (
    <div className="carousel">
      <button className="carousel__arrow carousel__arrow--prev" onClick={() => scrollBy(-1)} aria-label="Föregående"><IconChevronLeft size={20} /></button>
      <button className="carousel__arrow carousel__arrow--next" onClick={() => scrollBy(1)} aria-label="Nästa"><IconChevronRight size={20} /></button>
      <div className="carousel__track" ref={ref}>
        {React.Children.map(children, (c, i) => <div className={itemClass} key={i}>{c}</div>)}
      </div>
    </div>
  );
}

export function HeroCarousel({ slides }: { slides: { img: string; href: string; title: string; sub: string; cta?: string }[] }) {
  const [i, setI] = useState(0);
  const list = slides.slice(0, 8);
  useEffect(() => {
    if (list.length < 2) return;
    const t = setInterval(() => setI(v => (v + 1) % list.length), 6000);
    return () => clearInterval(t);
  }, [list.length]);
  if (!list.length) return null;
  return (
    <div className="hero">
      {list.map((s, idx) => (
        <a key={idx} href={s.href} className={'hero__slide' + (idx === i ? ' active' : '')} style={{ display: idx === i ? 'block' : 'none' }}>
          <img src={s.img} alt={s.title} loading={idx === 0 ? 'eager' : 'lazy'} />
          <span className="hero__caption">
            <span style={{ display: 'block', fontFamily: 'ABCGintoNord', fontSize: 28, lineHeight: 1.15 }}>{s.title}</span>
            <span style={{ display: 'block', fontSize: 14, maxWidth: 560 }}>{s.sub}</span>
            {s.cta && <span className="btn btn--primary" style={{ marginTop: 10, display: 'inline-flex' }}>{s.cta}</span>}
          </span>
        </a>
      ))}
      <button className="hero__nav hero__nav--prev" onClick={() => setI(v => (v - 1 + list.length) % list.length)} aria-label="Föregående"><IconChevronLeft /></button>
      <button className="hero__nav hero__nav--next" onClick={() => setI(v => (v + 1) % list.length)} aria-label="Nästa"><IconChevronRight /></button>
      <span className="hero__dots">
        {list.map((_, idx) => <button key={idx} className={'hero__dot' + (idx === i ? ' active' : '')} onClick={() => setI(idx)} aria-label={`Bild ${idx + 1}`} />)}
      </span>
    </div>
  );
}
