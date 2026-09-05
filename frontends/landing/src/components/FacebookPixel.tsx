import Script from "next/script";

// Meta/Facebook pixel base code — fires a PageView on every route via the
// root layout (this component is mounted once, above `children`), matching
// the `afterInteractive` strategy Next recommends for third-party analytics
// tags that don't block first paint. Rendered through next/script rather
// than a raw JSX <script> for the same reason as ColorSchemeInitScript:
// React 19 flags a bare <script> element during SSR.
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
