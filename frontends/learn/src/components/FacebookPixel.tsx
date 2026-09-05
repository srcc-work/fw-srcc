import Script from "next/script";

// Meta/Facebook pixel base code — installed here (not just on `landing`)
// because the real Purchase conversion happens in this app's course-selection
// checkout flow, which only exists behind login. Mirrors landing's
// FacebookPixel.tsx exactly, including the next/script (not raw <script>)
// pattern this codebase already uses to avoid React 19's SSR script warning.
const PIXEL_ID = "943688355429449";

const PIXEL_INIT_SCRIPT = `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${PIXEL_ID}');
fbq('track', 'PageView');`;

export function FacebookPixel() {
    return (
        <>
            <Script id="facebook-pixel" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: PIXEL_INIT_SCRIPT }} />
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
