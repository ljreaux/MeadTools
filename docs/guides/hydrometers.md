# Follow a batch with a wireless hydrometer

A floating hydrometer such as an iSpindel, Tilt or RAPT Pill sends a gravity reading every few minutes, so you can watch fermentation without opening the fermenter. This walkthrough connects one to a melomel you’ve just pitched and uses the readings to decide when to add nutrients and when to rack.

## Connect the device once

Open [Hydrometer setup](https://meadtools.com/account/hydrometer/setup) while signed in, or on mobile go to **Tools → Hydrometers → Hydrometer setup**. Choose your device and connection method and follow the steps on that screen. You set this up once per device, not once per batch.

- **iSpindel:** enter the MeadTools address and your token in the iSpindel’s configuration page, then add your calibration formula.
- **Tilt:** set up logging in the Tilt app with the address MeadTools gives you.
- **RAPT Pill:** create a custom data stream in RAPT Brew using the fields on the setup screen.

Give each device a name you’ll recognize, such as “Blue Tilt”. Drop it in a glass of water and wait for the first reading to show up under [Devices](https://meadtools.com/account/hydrometer/devices). Plain water should read close to 1.000. If it doesn’t, fix the calibration now rather than mid-batch.

> The logging address can include your account token. Don’t post screenshots that show it. If you regenerate the token, update every device.

## Link it to the batch

Sanitize the hydrometer and drop it into the fermenter after you take your own starting reading. Then open the brew in [Brews](https://meadtools.com/account/brews). Under **Wireless hydrometer**, choose the device and select **Link hydrometer**. New readings appear on the brew’s wireless chart.

Starting the other way around, from a device that’s already floating in a new batch? Open it in **Devices** and choose **Start Brew**. This creates a new brew and links it, but the brew has no recipe until you link one.

## Use the curve

In the app, open a hydrometer and tap **Hydrometer readings**. Pick **24 hours**, **7 days**, **30 days** or **All** above the chart, or **Custom** to choose the dates yourself.

- **Nutrient timing:** the curve tells you when gravity has dropped to the 1/3 sugar break without waiting for a manual reading. Log the last addition when it gets there.
- **A stall:** if the line flattens well above your estimated FG, check temperature and nutrients before the yeast settle out.
- **The finish:** when the line stays flat for several days, fermentation has probably finished.

Wireless readings are good for spotting trends but can drift, especially with fruit pulp or a layer of CO₂ bubbles on the device. Before choosing **Log FG**, take a reading with your regular hydrometer and log that. Use it to decide whether the device is reading high or low.

## Move it to the next batch

When you rack, take the hydrometer out and choose **Unlink hydrometer** in the brew. Its readings stay with that batch. Clean it and link it to the next brew.

## If readings stop

| What you see                       | Check                                                                                                             |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Device isn’t listed                | It hasn’t sent anything yet. Check its Wi-Fi or bridge, the address and that the token belongs to this account.   |
| Device updates, brew chart doesn’t | The device is linked to a different brew, or the chart’s date range excludes recent readings.                     |
| Readings jump around or seem wrong | Battery, a stuck bubble, or calibration. Compare with a manual reading. For an iSpindel, check the saved formula. |
| Only a RAPT cloud stream stopped   | Compare the stream settings in RAPT Brew with the current setup screen.                                           |

If you contact support, include the device type, roughly when readings stopped and which screen is missing them. Leave out the logging address.
