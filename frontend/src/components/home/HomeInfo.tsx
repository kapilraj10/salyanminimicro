"use client";
import { ChevronDown } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useToday } from "@/components/shared/TravelDays";
import { shortTravelDate } from "@/lib/travel-date";
import { placeLabel } from "@/lib/places";
import { useRoutes, isSalyan } from "./use-routes";
import { useTranslation } from "@/store/language-store";
import { localizeDigits } from "@/lib/format";
import { Call } from "@/components/shared/TravelShell";

export function BookingGuide() {
  const { t, language } = useTranslation();
  const { data } = useRoutes();
  const route = data?.find((r) => isSalyan(r.origin)) ?? data?.[0];
  const today = useToday();
  return (
    <section className="travel-width travel-section travel-guide">
      <div>
        <h2>{t.steps.title}</h2>
        <ol>
          {t.steps.items.map(({ title, text }, i) => (
            <li key={title}>
              <b>{localizeDigits(i + 1, language)}</b>
              <div>
                <h3>{title}</h3>
                {text}
              </div>
            </li>
          ))}
        </ol>
      </div>
      {route && today && (
        <div className="sample">
          <div>
            <div>
              <h3>
                {placeLabel(route.origin, t, true)} →{" "}
                {placeLabel(route.destination, t, true)}
              </h3>
              <dl>
                <div>
                  <dt>{t.search.seat}</dt>
                  <dd>{localizeDigits(4, language)}</dd>
                </div>
                <div>
                  <dt>{t.search.date}</dt>
                  <dd>{shortTravelDate(today, language).bs}</dd>
                </div>
              </dl>
              {t.search.sample}
            </div>
            <div>
              <QRCodeSVG
                aria-label={t.search.sample}
                value={t.search.sample}
                size={136}
                fgColor="var(--navy-900)"
                marginSize={2}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
export function HomeHelp() {
  const { t, language } = useTranslation();
  const ne = language === "ne";
  const questions = ne
    ? [
        [
          "टिकट रद्द गर्दा पैसा फिर्ता हुन्छ?",
          "रद्द गर्नुअघि टिकट नम्बर दिएर काउन्टरसँग फिर्ता हुने रकम बुझ्नुहोस्।",
        ],
        [
          "पैसा काटियो तर टिकट आएन भने के गर्ने?",
          "फेरि भुक्तानी नगर्नुहोस्। मेरो टिकट हेर्नुहोस्। टिकट नभेटिए कारोबार नम्बर लिएर फोन गर्नुहोस्।",
        ],
        [
          "कति सामान लैजान मिल्छ?",
          "ठूलो वा धेरै सामान छ भने टिकट काट्नुअघि काउन्टरमा फोन गरी ठाउँ र शुल्क बुझ्नुहोस्।",
        ],
        [
          "फोन हराए टिकट कसरी पाउने?",
          "अर्को फोनबाट आफ्नो खातामा लगइन गरी मेरो टिकट खोल्नुहोस्। लगइन गर्न नसके काउन्टरमा फोन गर्नुहोस्।",
        ],
      ]
    : [
        [
          "Can I get a refund?",
          "Before cancelling, call the counter with your ticket number to check the refund amount.",
        ],
        [
          "Money deducted but no ticket?",
          "Check My Ticket before paying again. If the ticket is missing, call with your transaction reference.",
        ],
        [
          "How much luggage can I bring?",
          "For large bags or extra luggage, call before booking to confirm space and charges.",
        ],
        [
          "What if I lose my phone?",
          "Log in on another phone and open My Ticket. Call the counter if you cannot sign in.",
        ],
      ];

  return (
    <section className="travel-width travel-section travel-help" id="contact">
      <div>
        <h2>
          {ne
            ? "सहयोग चाहियो? काउन्टरमा फोन गर्नुहोस्"
            : "Need help? Call the counter"}
        </h2>
        <p>
          {ne
            ? "रुट, समय वा टिकटबारे हामीलाई फोन गर्नुहोस्।"
            : "Ask about routes, times or tickets."}
        </p>
        <Call className="travel-primary" />
      </div>
      <div id="faq" aria-label={t.help.faq} role="group">
        {questions.map(([q, a], i) => (
          <details key={i} open={i === 0}>
            <summary>
              {q}
              <ChevronDown aria-hidden />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
