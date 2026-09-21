import Script from "next/script";

// Meta/Facebook pixel base code - fires a PageView on every route via the
// root layout. No SRCC-specific Pixel ID exists yet (fw-flextudy's real ID
// must never be reused here, separate business/analytics account) - this is
// a no-op until one is provided.
const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID;

function buildPixelInitScript(pixelId: string) {
    return `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${pixelId}');
fbq('track', 'PageView');`;
}

export function FacebookPixel() {
    if (!PIXEL_ID) return null;

    return (
        <>
            <Script id="facebook-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: buildPixelInitScript(PIXEL_ID) }} />
            <noscript>
                {/* eslint-disable-next-line @next/next/no-img-element -- Meta's own fallback pixel, not a real content image */}
                <img
                    height="1"
                    width="1"
                    style={{ display: "none" }}
                    src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`}
                    alt=""
                />
            </noscript>
        </>
    );
}
