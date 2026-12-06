`user-country.mmdb` is the offline country lookup database from
[ip-location-db](https://github.com/sapics/ip-location-db/tree/main/user-country),
published under PDDL-1.0.

Refresh it with `npm run geoip:update` and restart the app so the new database
is loaded. The lookup is approximate and runs locally; visitor IP addresses
are not sent to the database publisher.
