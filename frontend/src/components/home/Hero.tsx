"use client";
import { useTranslation } from "@/store/language-store";
import { SearchForm } from "./SearchForm";

export function Hero() {
  const { t } = useTranslation();
  return (
    <section id="top">
      <div className="travel-hero">
        <svg
          aria-hidden="true"
          viewBox="0 0 1280 540"
          preserveAspectRatio="xMaxYMax slice"
          className="scene-wide"
        >
          <circle cx="905" cy="178" r="54" fill="var(--amber)"></circle>
          <path
            d="M0 250 L120 190 L230 236 L370 150 L520 232 L640 176 L770 226 L900 168 L1040 214 L1160 140 L1280 200 V540 H0Z"
            fill="#35568F"
          ></path>
          <path
            d="M0 320 L150 262 L300 316 L470 238 L640 312 L800 250 L960 302 L1120 232 L1280 290 V540 H0Z"
            fill="#274679"
          ></path>
          <path
            d="M0 396 L190 330 L380 384 L600 318 L820 372 L1030 316 L1280 372 V540 H0Z"
            fill="#1D3866"
          ></path>
          <path d="M0 412 H1280 V540 H0Z" fill="#0E1D3B"></path>
          <path
            d="M0 446 H1280"
            stroke="var(--amber)"
            strokeWidth="4"
            strokeDasharray="44 30"
          ></path>
          <g transform="translate(790 268)">
            <ellipse cx="158" cy="164" rx="164" ry="8" fill="#081228"></ellipse>
            <path
              d="M14 26 Q16 6 38 6 H214 Q236 6 250 24 L282 72 Q312 78 314 100 V138 Q314 148 304 148 H16 Q6 148 6 138 V60Z"
              fill="#ffffff"
            ></path>
            <path d="M6 104 H314 V122 H6Z" fill="var(--amber)"></path>
            <path
              d="M30 24 H86 V68 H26 V30Z M96 24 H152 V68 H96Z M162 24 H210 V68 H162Z M220 24 Q232 24 240 34 L264 68 H220Z"
              fill="var(--navy-900)"
            ></path>
            <path
              d="M157 76 V146 M215 76 V146"
              stroke="#C3CDDF"
              strokeWidth="2"
            ></path>
            <path d="M296 84 Q310 88 312 98 H296Z" fill="#FFE2A8"></path>
            <path d="M30 0 H200 V6 H30Z" fill="#8EA3C7"></path>
            <circle cx="68" cy="146" r="22" fill="#0B1730"></circle>
            <circle cx="68" cy="146" r="10" fill="#C3CDDF"></circle>
            <circle cx="254" cy="146" r="22" fill="#0B1730"></circle>
            <circle cx="254" cy="146" r="10" fill="#C3CDDF"></circle>
          </g>
        </svg>
        <svg aria-hidden="true" viewBox="0 0 390 372" className="scene-phone">
          <circle cx="306" cy="140" r="30" fill="var(--amber)"></circle>
          <path
            d="M0 190 L70 150 L140 184 L230 132 L310 176 L390 138 V372 H0Z"
            fill="#35568F"
          ></path>
          <path
            d="M0 226 L90 190 L190 224 L290 180 L390 218 V372 H0Z"
            fill="#274679"
          ></path>
          <path d="M0 262 H390 V372 H0Z" fill="#0E1D3B"></path>
          <path
            d="M0 284 H390"
            stroke="var(--amber)"
            strokeWidth="3"
            strokeDasharray="24 16"
          ></path>
          <g transform="translate(198 186) scale(.54)">
            <path
              d="M14 26 Q16 6 38 6 H214 Q236 6 250 24 L282 72 Q312 78 314 100 V138 Q314 148 304 148 H16 Q6 148 6 138 V60Z"
              fill="#ffffff"
            ></path>
            <path d="M6 104 H314 V122 H6Z" fill="var(--amber)"></path>
            <path
              d="M30 24 H86 V68 H26 V30Z M96 24 H152 V68 H96Z M162 24 H210 V68 H162Z M220 24 Q232 24 240 34 L264 68 H220Z"
              fill="var(--navy-900)"
            ></path>
            <circle cx="68" cy="146" r="22" fill="#0B1730"></circle>
            <circle cx="68" cy="146" r="10" fill="#C3CDDF"></circle>
            <circle cx="254" cy="146" r="22" fill="#0B1730"></circle>
            <circle cx="254" cy="146" r="10" fill="#C3CDDF"></circle>
          </g>
        </svg>
        <div className="travel-width">
          <h1>{t.hero.title}</h1>
          <p>{t.hero.description}</p>
        </div>
      </div>
      <SearchForm />
    </section>
  );
}
