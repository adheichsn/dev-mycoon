// /app/api/event/status/route.js
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractAuthToken } from "@/lib/auth/extractToken";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

export async function GET(req) {
    try {
        const { token } = await extractAuthToken(req);
        if (!token?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const url = new URL(req.url);
        const playerId = url.searchParams.get("player_id");
        if (!playerId) {
            return NextResponse.json(
                { error: "Missing player_id" },
                { status: 400 }
            );
        }

        const [[row]] = await db.query(
            `
      SELECT
          p.id,
          p.user_id,
          p.last_score,
          p.status,
          p.event_tag,
          p.elearning_id,
          p.elearning_type,
          JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.mdl_score_pushed') AS pushed,
          JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.mdl_score_pushed_at') AS pushed_at,
          JSON_EXTRACT(COALESCE(p.scenario_json, JSON_OBJECT()), '$.summary.mdl_score_push_response') AS push_resp
      FROM players p
      WHERE p.id = ? AND p.user_id = ?
      LIMIT 1
      `,
            [playerId, token.id]
        );

        if (!row) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        const clean = {
            player_id: row.id,
            status: row.status,
            lastScore: row.last_score ?? null,
            pushed:
                row.pushed === 1 ||
                row.pushed === true ||
                row.pushed === "true",
            pushedAt: row.pushed_at
                ? String(row.pushed_at).replace(/(^"|"$)/g, "")
                : null,
            pushResponse: row.push_resp ? JSON.parse(row.push_resp) : null,
            context: {
                event_tag: row.event_tag,
                elearning_id: row.elearning_id,
                elearning_type: row.elearning_type,
            },
        };

        return NextResponse.json({ ok: true, data: clean }, { status: 200 });
    } catch (err) {
        console.error("GET /api/event/status error:", err);
        return NextResponse.json(
            { error: "Internal Server Error" },
            { status: 500 }
        );
    }
}
