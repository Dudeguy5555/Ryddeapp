# Ryddeapp

Ryddeapp er en mobiltilpasset webapplikasjon der familiemedlemmer logger inn, registrerer utført husarbeid og får oversikt over familiens aktivitet og poeng.

## Kjøre appen

1. Installer avhengigheter: `npm install`
2. Start serveren: `npm start`
3. Åpne `http://localhost:3000`

## Teknologier

- HTML, CSS og JavaScript i frontend
- Node.js og Express i backend
- SQLite som relasjonsdatabase
- `express-session` for innlogging
- `bcrypt` for passordhasher

## API-endepunkter

| Metode | Endepunkt | Beskyttet | Beskrivelse |
| --- | --- | --- | --- |
| POST | `/api/register` | Nei | Oppretter familie og bruker |
| POST | `/api/login` | Nei | Logger inn og oppretter sesjon |
| POST | `/api/logout` | Ja | Avslutter sesjonen |
| GET | `/api/session` | Nei | Returnerer innloggingsstatus og bruker |
| GET | `/api/dashboard` | Ja | Henter familie, poeng, oppgaver og aktiviteter |
| GET | `/api/family` | Ja | Henter familien og medlemmenes statistikk |
| POST | `/api/completions` | Ja | Registrerer utført husarbeid for innlogget bruker |
| POST | `/api/chores` | Ja, admin | Legger til en ny husarbeidsoppgave i brukerens familie |

Beskyttede API-endepunkter kontrollerer først at `req.session.user` finnes. Registrering av arbeid verifiserer dessuten at oppgaven tilhører brukerens familie.

## Datasikkerhet og rettigheter

- Passord lagres som bcrypt-hash med kostnadsfaktor 12.
- Sesjons-ID lagres i en HTTP-only cookie.
- Sesjonen har gyldighet i åtte timer.
- Sesjonen regenereres ved innlogging og utlogging.
- Serveren validerer brukernavn, passord, oppgave-ID og varighet.
- Frontend-siderbeskyttelse og API-beskyttelse hindrer uinnloggede brukere fra å få tilgang.
- Rollen `admin`/`member` finnes i databasen. Enhetlige administratorrettigheter er ikke implementert som funksjonalitet i dagens flate; dette er en utvidelse som kan legges til uten at de beskyttede brukerfunksjonene endres.
