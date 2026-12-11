#!/bin/sh
# Kanca olayını uygulamaya iletir, cevabı araca geri yazar. Uygulama dışında sessizdir.
[ -n "$MEOW_URL" ] || exit 0
curl -sS --noproxy '*' --max-time 605 -H "x-token: $MEOW_TOKEN" -H "x-session: $MEOW_SESSION" --data-binary @- "$MEOW_URL/$1" 2>/dev/null
exit 0
