import type { Metadata } from "next";

import { publicApexOrigin } from "../public-api";
import { DOC_BODY, DOC_H2, DOC_LEDE, DOC_SECTIONS } from "../docs/docs-nav";
import { FOCUS, PAGE_NARROW, PAGE_TITLE } from "../ui/design";
import { AppLink } from "../ui/link";

import { PRIVACY_CONTACT, PRIVACY_UPDATED } from "./contact";

/**
 * `/privacy`: what openproduct keeps about a person, in words they can check.
 *
 * Static, no read. Every statement is about what the code does today, so a
 * change to what is stored changes this page in the same pull request. The
 * list of tables that hold a person's id is `packages/db/src/subject-registry.ts`;
 * what a download holds and what a deletion removes are decided there.
 */
export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Privacy",
  description: "What openproduct keeps about you, who else sees it, and how to get a copy of it or have it deleted.",
  ...(publicApexOrigin() ? { alternates: { canonical: `${publicApexOrigin()}/privacy` } } : {}),
};

const LINK = `text-foreground underline underline-offset-4 ${FOCUS}`;
const LIST = "m-0 mt-3 grid list-disc gap-2 pl-5 text-[16.5px] leading-[1.7] text-copy max-sm:text-[15.5px]";

export default function PrivacyPage() {
  return (
    <main className={PAGE_NARROW}>
      <h1 className={PAGE_TITLE}>Privacy</h1>
      <p className={DOC_LEDE}>
        You can read openproduct without an account, and we don&rsquo;t follow you around. This page says what we keep
        when you do sign in, who else sees it, and how to have it deleted.
      </p>

      <div className={DOC_SECTIONS}>
        <section id="account">
          <h2 className={DOC_H2}>When you sign in</h2>
          <ul className={LIST}>
            <li>
              <strong>With GitHub or Google:</strong> we keep the ID number they have for you and the day you connected
              it. We don&rsquo;t ask for your email address. Your name there is shown to you once and not kept.
            </li>
            <li>
              <strong>With Orunbase, or an email and a password:</strong> Orunbase holds your account and your email
              address. openproduct keeps an ID for you and, if you chose a password here, a scrambled form of it that
              can&rsquo;t be turned back into the password.
            </li>
            <li>
              <strong>Staying signed in:</strong> a session lasts up to 30 days. We don&rsquo;t keep your IP address or
              your browser with it.
            </li>
          </ul>
        </section>

        <section id="public">
          <h2 className={DOC_H2}>What is public</h2>
          <p className={DOC_BODY}>
            Listings, posts, comments and collections are public, with the name and handle you chose. Your profile is
            public only if you turn that on in Settings.
          </p>
        </section>

        <section id="private">
          <h2 className={DOC_H2}>What stays private</h2>
          <p className={DOC_BODY}>
            What you save, your notifications and your settings are for you. Private messages to a crew, replies to an
            ask and applications for a role are seen by you and that product&rsquo;s crew. If you report something, the
            person you reported isn&rsquo;t told who did.
          </p>
        </section>

        <section id="cookies">
          <h2 className={DOC_H2}>Cookies</h2>
          <p className={DOC_BODY}>
            We use cookies only to sign you in and to finish something you started before signing in. Your theme, your
            recent searches and unfinished drafts are kept in your own browser. There are no advertising or analytics
            cookies.
          </p>
        </section>

        <section id="others">
          <h2 className={DOC_H2}>Who else handles it</h2>
          <ul className={LIST}>
            <li>
              <strong>Cloudflare</strong> runs the site and keeps short-lived technical logs of requests.
            </li>
            <li>
              <strong>Supabase</strong> holds the database, in Singapore.
            </li>
            <li>
              <strong>Orunbase</strong> holds the account of anybody who signs in with it, and sends the weekly digest
              to people who ask for it.
            </li>
            <li>
              <strong>GitHub and Google</strong> know that you signed in here, if you use them for that.
            </li>
          </ul>
          <p className={DOC_BODY}>We don&rsquo;t sell what we know about you, and there are no ads.</p>
        </section>

        <section id="yours">
          <h2 className={DOC_H2}>Get a copy, or have it deleted</h2>
          <p className={DOC_BODY}>
            <AppLink href="/me/settings" className={LINK}>
              Settings
            </AppLink>{" "}
            has a button that downloads what you have put here.
          </p>
          <p className={DOC_BODY}>
            When your account is deleted, your profile, ways to sign in, follows and saved items go with it. Posts in
            other people&rsquo;s conversations stay, without your name. Records of moderation stay too, without you in
            them.
          </p>
        </section>

        <section id="contact">
          <h2 className={DOC_H2}>Who runs openproduct</h2>
          <p className={DOC_BODY}>
            openproduct is made by Sourceplane.
            {PRIVACY_CONTACT ? (
              <>
                {" "}
                To ask about this page or to have your account deleted, write to{" "}
                <a href={`mailto:${PRIVACY_CONTACT}`} className={LINK}>
                  {PRIVACY_CONTACT}
                </a>
                .
              </>
            ) : null}
          </p>
          <p className={DOC_BODY}>Last changed on {PRIVACY_UPDATED}.</p>
        </section>
      </div>
    </main>
  );
}
