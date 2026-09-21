// Tiny local CONNECT-tunnel proxy so Bun's native fetch (which resolves DNS
// via the OS resolver directly, bypassing node:dns and any JS-level monkeypatch)
// can still reach hosts the ISP DNS-hijacks. Only overrides the specific
// hijacked hostname's target IP; everything else tunnels through untouched
// via real DNS. TLS itself is untouched (raw byte tunnel), so cert/SNI
// validation on the client side works normally against the real server.
import net from "node:net";
import http from "node:http";

const OVERRIDES = {
  "kzuvsgxqanawydghfqqp.supabase.co": "104.18.38.10",
};

const server = http.createServer((req, res) => {
  res.writeHead(405);
  res.end("CONNECT only");
});

server.on("connect", (req, clientSocket, head) => {
  const [host, portStr] = req.url.split(":");
  const port = parseInt(portStr, 10) || 443;
  const targetHost = OVERRIDES[host] || host;

  const serverSocket = net.connect(port, targetHost, () => {
    clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    serverSocket.write(head);
    serverSocket.pipe(clientSocket);
    clientSocket.pipe(serverSocket);
  });

  serverSocket.on("error", () => clientSocket.end());
  clientSocket.on("error", () => serverSocket.end());
});

server.listen(8899, "127.0.0.1", () => console.log("mini-proxy listening on 127.0.0.1:8899"));
