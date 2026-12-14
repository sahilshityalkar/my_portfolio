import type { LabMeta } from "@/lab/types";

export const meta: LabMeta = {
  slug: "cron",
  index: "082",
  title: "Cron",
  summary:
    "Type a cron expression and read it in words, see the five sets of values it allows, and list its next ten runs on the clock of your time zone or any other, clock changes included.",
  blurb: "Type a cron expression, read it in words and list its next ten runs.",
  tech: "TypeScript · Intl.DateTimeFormat · IANA time zones",
  category: "Tools",
  notes: [
    "A cron expression is five sets: minutes, hours, days of the month, months and days of the week. A list, a range and a step (`1,15` or `9-17` or `*/15`) are only ways of writing a set, and the strips above draw each set as the cells it allows. A run is a minute where every set agrees, except for one rule.",
    "The two day fields are not joined with and. In Vixie cron and its descendants such as cronie, which most Linux systems run, if both day fields are restricted a day needs to match only one of them, so `0 9 1-7 * 1` runs on the first seven days of every month and on every Monday, not on the first Monday. And the test for restricted is whether the field’s text starts with `*`, so `*/2` counts as unrestricted and switches the rule back to and. The runs list says which field let each day in.",
    "The runs are found on the wall clock of the chosen zone, not by adding minutes: the search walks local dates forward, keeps the days the sets allow, and turns each allowed time into an instant with `Intl.DateTimeFormat`, checking every UTC offset the zone uses around that date. A time the clock skips when it goes forward has no instant and is listed as skipped; a time in the hour that repeats when it goes back has two, and both are listed.",
    "That literal reading is what this page shows, and real daemons differ here. The cron(8) manual of Vixie cron and cronie describes a special case for clock changes of under three hours: jobs at a fixed time that fall in a skipped interval run soon after the change, and those in a repeated interval are not run again. If a job must run exactly once a day, schedule it outside the hours your zone changes, or run cron in UTC.",
  ],
  controls: [
    "Expression: type to read it again",
    "Runs: select one to mark it on the five sets",
    "Start at the next clock change: lists the runs around it",
  ],
  added: "2026-12-03",
};
