# Hydrometer readings

Wireless hydrometers post readings straight to the API. Each user has one hydrometer token, which identifies the account in place of a sign-in. Readings are stored in `logs`, attached to a device and, if the device is linked to one, a brew.

## Ingest routes

| Device | Route | Token goes in |
| --- | --- | --- |
| iSpindel | `POST /api/ispindel` | JSON body, `token` |
| Tilt | `POST /api/hydrometer/tilt` | Query string, `?token=` (body can be JSON or form-encoded) |
| RAPT Pill | `POST /api/hydrometer/rapt-pill`, and `/rapt-pill/cloud` for RAPT cloud streams | See the route |

Each route calls `verifyToken` in `apps/web/lib/db/iSpindel.ts` to find the user, finds or registers the device by name, then writes the log with `createLog`. The setup instructions shown to users come from `packages/brew-domain/src/hydrometer-setup.ts`. Keep them in sync when a route changes.

`POST /api/hydrometer/token` creates or regenerates the token. Regenerating it breaks every device still using the old one.

## Gravity

If a device has calibration `coefficients` (a cubic polynomial in tilt angle, set for iSpindels), the route computes `calculated_gravity` with `calcGravity` and uses it instead of the gravity the device reports. The linked brew’s `latest_gravity` is updated from each reading. `sendEmailUpdate` sends the optional 1/3 sugar break and final gravity alert emails.

## Devices and brews

`devices.brew_id` is the brew currently receiving readings. `logs.brew_id` is fixed when the reading is written, so a reading stays with its brew after the device moves on.

- **Start Brew** (`POST /api/hydrometer/brew`, `startBrew`) creates a new brew with no recipe and points the device at it. A device that’s already linked can’t start a second brew.
- **Link hydrometer** on an existing tracked brew points the device at it and can adopt the device’s earlier unassigned readings.
- **Unlink** clears `devices.brew_id`. Earlier readings stay on the brew.
- **Ending** a hydrometer brew (`endBrew`) sets its end date and frees its equipment.

The pure rules for these transitions are in `packages/brew-domain/src/hydrometer-lifecycle.ts`. Persistence is in `apps/web/lib/db/iSpindel.ts` and `apps/web/lib/db/brews.ts`.

## Charts

Web draws wireless readings in `apps/web/components/brews/BrewTimelineCharts.tsx`. Mobile uses `apps/mobile/src/hydrometers/`. Both use `packages/brew-domain/src/hydrometer.ts` to shape the data. Manual gravity entries and device logs are separate series.

## Testing locally

Post a reading with curl, using the token from the hydrometer setup page:

```sh
curl -X POST http://localhost:3000/api/ispindel \
  -H 'Content-Type: application/json' \
  -d '{"token":"<token>","name":"Test iSpindel","angle":45.2,"temperature":20,"temp_units":"C","battery":4.1,"gravity":1.050,"interval":900}'
```

Run `npm run test:brew-domain` and `npm test --workspace @meadtools/mobile`. Check a new device, a device already linked elsewhere, relinking and that old readings stay on the original brew. Readings are private, so also check that another account can’t see them.
