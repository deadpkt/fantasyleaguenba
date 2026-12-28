# Discord ბოტი

უფასოა და ცალკე სერვერი არ სჭირდება:

- **GitHub Actions** ყოველ ~10 წუთში უშვებს `bot.py`-ს: ის კითხულობს საიტის API-ს და არხებში მხოლოდ ახალ ამბავს წერს.
- **Vercel** (`api/discord.py`) პასუხობს ბრძანებებს.

ბოტს Discord-ში მწვანე წერტილი არ აქვს, რადგან მუდმივად დაკავშირებული არ არის.

| არხი (სახელში უნდა ეწეროს) | რას წერს |
| --- | --- |
| `welcome` | მისალმება, არხების აღწერა, საიტის ბმულები |
| `წესები` | ქულები, შემადგენლობა, პლეიოფი (ESPN-ის პარამეტრებიდან) |
| `ზოგადი` | Monster Game: 90+ ფენტეზი ქულა, თამაშის დროს თვითონ ახლდება |
| `trash` | კვირის სირცხვილის დაფა |
| `ცხრილი` | ერთი სურათი, რომელიც ყოველი კვირის მერე ახლდება |
| `შედეგები` | კვირის ანგარიშები და გმირები |
| `ტრეიდები` | ყველა ახალი ტრეიდი და ტრავმა (ვინ გახდა OUT ან DTD) |
| `პროგნოზები` | გამოკითხვა ყოველ მატჩზე და კვირის MVP |

## ბრძანებები

- `/live`: ამ კვირის მატჩები, ანგარიში და მოგების შანსი
- `/ცხრილი`: ლიგის ცხრილი
- `/გუნდი`: შემადგენლობა, ამ კვირის მატჩი და ტრავმები
- `/მოთამაშე`: საშუალო, ბოლო თამაშები, ტრავმა
- `/ტრავმები`: ყველა გუნდის ან ერთი გუნდის ტრავმები

## ჩართვა (ერთხელ, როცა კოდი `main`-შია)

1. <https://discord.com/developers/applications> → **New Application**.
2. **General Information** → დააკოპირე **Public Key**. Vercel → პროექტი → **Settings → Environment Variables**:
   Name `DISCORD_PUBLIC_KEY`, Value ეს გასაღები. მერე **Deployments** → ბოლო → **Redeploy**.
3. **Bot** → **Reset Token** → დააკოპირე. Token პაროლივითაა: არავის გაუგზავნო და კოდში არ ჩაწერო.
   GitHub → **Settings → Secrets and variables → Actions → New repository secret**: Name `DISCORD_BOT_TOKEN`, Secret ეს token.
4. **General Information** → **Application ID** ჩასვი ამ ბმულში `APP_ID`-ის ადგილას, გახსენი და აირჩიე სერვერი:
   `https://discord.com/oauth2/authorize?client_id=APP_ID&scope=bot+applications.commands&permissions=562949953539072`
5. GitHub → **Actions → Discord bot → Run workflow**. მონიშნე „შეცდომა წითლად მაჩვენე“. პირველივე გაშვება
   არხებსაც შეავსებს და ბრძანებებსაც ჩართავს.

## გაშვება ყოველ 10 წუთში

GitHub-ის საკუთარი განრიგი სინამდვილეში 3-8 საათში ერთხელ ეშვება, ამიტომ ბოტს cron-job.org უშვებს:

- `POST https://api.github.com/repos/deadpkt/fantasyleaguenba/actions/workflows/discord-bot.yml/dispatches`, body `{"ref":"main"}`
- Header `Authorization: Bearer ...`: GitHub-ის fine-grained token, მხოლოდ ამ რეპოზე, **Actions: Read and write**.
  ვადის გასვლის მერე ახალი უნდა ჩაიწეროს. კოდში არ ჩაწერო.

თუ რომელიმე არხში წერა მხოლოდ ადმინს შეუძლია, ბოტის როლს იქ მიეცი View Channel, Send Messages, Embed Links,
Attach Files, Read Message History და Create Polls.

## პარამეტრები (GitHub → Settings → Secrets and variables → Actions → Variables)

- `MONSTER_POINTS`: რამდენი ქულიდან იწერება Monster Game (ჩვეულებრივ 90)
- `SITE_URL`: საიტის მისამართი, თუ შეიცვალა (მაშინ Vercel-შიც იგივე სახელით)
- `DISCORD_GUILD_ID`: მხოლოდ თუ ბოტი რამდენიმე სერვერზეა

თუ რეპოში 60 დღე არაფერი შეიცვალა, GitHub ავტომატურ გაშვებას თიშავს: Actions-ში **Enable workflow** ისევ რთავს.

## გასინჯვა Discord-ის გარეშე

`DRY_RUN=out python bot/bot.py`: შეტყობინებები და სურათები `out` საქაღალდეში ჩაიწერება.
