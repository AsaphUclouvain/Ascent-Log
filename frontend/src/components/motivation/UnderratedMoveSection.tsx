"use client";
import Image from 'next/image'
/**
 * "The Underrated Move" — a persistent reminder tied directly to a feature
 * that already exists in this app: the Approach notes (brute_force_notes /
 * optimized_approach_notes) captured on every attempt in Session.tsx.
 *
 * The point isn't generic advice — it's that the app already asks for this
 * on every ascent, and it's the field most likely to get skipped when
 * rushing to submit. This section exists to make skipping it visible.
 *
 * Pass the attempts you already have in Dashboard (from useAttempts()) —
 * this component stays presentational/pure, no fetching of its own.
 */

type AttemptLike = {
  brute_force_notes?: string | null;
  optimized_approach_notes?: string | null;
};

export default function UnderratedMoveSection({ attempts }: { attempts: AttemptLike[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-8 md:gap-3 px-6 py-8 sm:p-10">
       <div className="grid grid-cols-12 gap-y-8 gap-x-2 pl-6 sm:pl-0 font-sans text-sm sm:text-base">
          <div className="relative col-start-1 col-end-10 grid place-items-center">
            <div className="absolute h-[1em] w-full bg-[#e25460] -top-[0.3em] -left-[2.2em]"></div>
            <div className="absolute h-full w-[1em] bg-[#71c9ca] -top-[1.4em] -left-[1.4em]"></div>
            <p>Every person who’s actually passed the interview did the same unglamorous thing: 
            after solving, they stopped and wrote down—in plain words, not code—what their approach was and why it worked...</p>
          </div>
          <div className="relative col-start-3 col-end-12 grid place-items-center">
            <div className="absolute h-[1em] w-full bg-[#71c9ca] -top-[0.3em] -left-[2.2em]"></div>
            <div className="absolute h-full w-[1em] bg-[#060c10] -top-[1.4em] -left-[1.4em]"></div>
            <p>You already have a place for this: Approach—your brute-force and optimized notes on every ascent.
            It’s easy to skip when you’re eager for the next problem.</p>
          </div>
          <div className="relative col-start-2 col-end-11 grid place-items-center">
            <div className="absolute h-[1em] w-full bg-[#060c10] -top-[0.3em] -left-[2.2em]"></div>
            <div className="absolute h-full w-[1em] bg-[#e25460] -top-[1.4em] -left-[1.4em]"></div>
            <p>That’s exactly why it’s underrated. It never feels urgent, but when the interview comes...</p>
          </div>
      </div>
      <div className="mx-auto w-full max-w-[280px] md:max-w-none">
        <Image alt="" src="/hacker.svg" height={500} width={500} className="h-auto w-full"/>
      </div>
    </div>
  );
}