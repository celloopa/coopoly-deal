import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";

const file = process.env.PRIVATE_INVITE_FILE;
const secret = file ? readFileSync(file, "utf8").trim() : "";
if (file && !/^[0-9a-f]{64}$/.test(secret)) throw Error("Invalid invite file");

function valid(value: string) {
  return (
    /^[0-9a-f]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(secret), Buffer.from(value))
  );
}

const gate = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Private game</title><body style="color:#f5ead0;background:#10352b;font:18px system-ui;text-align:center;padding-top:25vh">
<h2>Private game</h2><p id="message">Open the full invite link from your host.</p>
<script>
const key = new URLSearchParams(location.hash.slice(1)).get("invite");
if (key) {
  history.replaceState(null, "", location.pathname);
  document.getElementById("message").textContent="Checking invitation…";
  fetch("/unlock",{method:"POST",headers:{"X-Invite":key}}).then(r=>{
    if(!r.ok) throw Error();
    location.reload();
  }).catch(()=>document.getElementById("message").textContent="Could not join. Ask your host for a fresh link.");
}
</script>`;

export function checkInvite(req: Request, url: URL): Response | undefined {
  if (!file) return;
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  };
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://" + req.headers.get("host")) {
    return new Response(null, { status: 403, headers });
  }
  if (
    url.pathname === "/unlock" &&
    req.method === "POST" &&
    valid(req.headers.get("X-Invite") ?? "")
  ) {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        "Set-Cookie":
          "__Host-game=" + secret + "; Path=/; Secure; HttpOnly; SameSite=Lax",
      },
    });
  }
  const cookie = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-game=([^;]+)/)?.[1];
  if (valid(cookie ?? "")) return;
  if (
    req.method === "GET" &&
    (url.pathname === "/" || /^\/join\/[a-z0-9]+$/i.test(url.pathname))
  ) {
    return new Response(gate, {
      status: 401,
      headers: {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
        "X-Frame-Options": "DENY",
      },
    });
  }
  return new Response(null, { status: 403, headers });
}

// Only an authenticated HTML response can contain a shareable invite.
// Avoid durable local storage and support fresh tabs with a session cookie.
export function withInvite(response: Response) {
  if (!file || !response.headers.get("content-type")?.startsWith("text/html"))
    return response;
  return new HTMLRewriter()
    .on("head", {
      element(head) {
        head.append(
          `<meta name="game-invite" content="${secret}"><script>if(location.hash.startsWith("#invite="))history.replaceState(null,"",location.pathname)</script>`,
          { html: true },
        );
      },
    })
    .transform(response);
}
