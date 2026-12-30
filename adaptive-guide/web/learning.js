// Same-origin live client. Enable only after the visitor has opted in.
export function liveClient(base = "/api/live") {
  async function send(path, method = "GET", data) {
    const response = await fetch(base + path, {
      method, credentials: "same-origin", cache: "no-store",
      headers: { "X-BAI-Action": "live", "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
      keepalive: method !== "GET",
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw Error("Live request failed (" + response.status + ")");
    return response.json();
  }
  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)),
      byte => byte.toString(16).padStart(2, "0")).join("");
  }
  return {
    read: () => send("/layout"),
    enable: () => send("/enable", "POST", { consent: true }),
    forget: () => send("/profile", "DELETE"),
    async record(section) {
      const body = { section, event_id: id() };
      try {
        return await send("/events", "POST", body);
      } catch (error) {
        // One retry after a network interruption. The same ID cannot count twice.
        if (!(error instanceof TypeError || error.name === "TimeoutError")) throw error;
        return send("/events", "POST", body);
      }
    }
  };
}
