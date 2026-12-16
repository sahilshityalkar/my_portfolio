import Link from "next/link";
import { work } from "@/content/work";
import { builds } from "@/lab/registry";
import { links, profile } from "@/content/profile";
import { plain } from "@/components/Draftable";
import { CaseVisual } from "@/components/CaseVisual";
import { heroCase } from "@/components/sections/Work";
import { CopyEmail } from "@/components/CopyEmail";
import { LabThumb } from "@/components/lab/LabThumb";
import { labTileStill } from "@/content/lab";

/**
 * The three ways in, under the name: Work, Lab, Contact. A server component,
 * so the experiment count is read from the registry here and only the number
 * reaches the page.
 *
 * Each tile is one link that covers the whole tile (its focus ring is the
 * tile's outline), and nothing interactive sits inside a link: what else a
 * tile offers (the As built toggle, Copy, Résumé) is a sibling laid over it.
 * The drawing and the contact lines let the pointer through to the link
 * beneath, except on their own controls.
 *
 * From lg the Work tile is the first screen's one lit object: Plate I as a
 * raised sheet, with its As built lens and toggle. The Lab tile is the lab's
 * own night paper, as the lab band further down is, with one faint still
 * under its count. Below lg the tiles are compact (a title and one line
 * each), and Plate I stays in the ReplyAI entry of the Work section.
 */
export function Tiles() {
  // the same case whose card in the Work section shows its screenshot from lg
  const lead = heroCase;
  const place = `${plain(profile.location)} · UTC+5:30`;
  return (
    <div data-measure-yield className="tiles print:hidden">
      <div data-tile="work" className="tile tile-sheet">
        <a href="#work" className="tile-link">
          <span className="tile-foot">
            <span className="tile-title t-lede">Work</span>
            <span className="tile-note t-meta">{work.length} case studies</span>
            <Arrow />
          </span>
        </a>
        {lead?.image ? <CaseVisual c={lead} seed={3} asBuilt={lead.image} /> : null}
      </div>

      <div data-tile="lab" className="tile tile-dark">
        <Link href="/lab" className="tile-link" aria-label={`Lab, ${builds.length} interactive experiments`}>
          <span className="tile-num">{builds.length}</span>
          {/* on a screen large enough to give it room: one still from the
              lab, faint, in the tile's empty lower half (globals.css) */}
          <LabThumb slug={labTileStill} theme="night" sizes="16rem" className="tile-still" />
          <span className="tile-note t-meta">interactive experiments</span>
          <span className="tile-foot">
            <span className="tile-title t-lede">Lab</span>
            <Arrow />
          </span>
        </Link>
      </div>

      <div data-tile="contact" className="tile tile-plain">
        <a href="#contact" className="tile-link">
          <span className="tile-foot">
            <span className="tile-title t-lede">Contact</span>
            <Arrow />
          </span>
        </a>
        <div className="tile-facts">
          {links.email ? (
            <p className="tile-mail">
              <span className="[overflow-wrap:anywhere]">{links.email}</span>
              <CopyEmail email={links.email} compact />
            </p>
          ) : null}
          <p className="tile-place">
            {place}
            {/* only where the header has no Résumé button: below sm, and from
                md to 860px; from lg the header always carries it */}
            {links.resume ? (
              <a href={links.resume} className="tile-resume t-meta link-draw text-ink">
                Résumé
              </a>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}

function Arrow() {
  return (
    <span aria-hidden="true" className="tile-arrow">
      →
    </span>
  );
}
