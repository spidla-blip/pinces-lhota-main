import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function newEvening(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Založit první večer' }).click();
  await expect(page.getByRole('heading', { name: 'Inventář a ceny' })).toBeVisible();
}

async function addPerson(page: Page, name: string, player = true) {
  await page.getByRole('button', { name: /\+ Přidat/ }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Jméno').fill(name);
  const box = dlg.getByLabel('Hraje turnaj (hráč)');
  if ((await box.isChecked()) !== player) await box.click();
  await dlg.getByRole('button', { name: 'Přidat', exact: true }).click();
  await expect(dlg).toBeHidden();
}

async function expectPdfDownload(page: Page, buttonName: string) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: buttonName }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const path = await download.path();
  if (!path) throw new Error('PDF soubor nebyl vytvořen.');
  const bytes = await readFile(path);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
}

test('pokladna: čárky, vrácení, přežije reload, QR a platba', async ({ page }) => {
  await newEvening(page);
  await page.getByLabel('Číslo účtu nebo IBAN').fill('19-2000145399/0800');
  await expect(page.getByText('Platný účet · CZ65 0800 0000 1920 0014 5399')).toBeVisible();
  await page.getByLabel('Číslo účtu nebo IBAN').blur();

  await page.getByRole('button', { name: 'Pokladna' }).click();
  await addPerson(page, 'Tomáš Říha', false);
  await page.getByRole('button', { name: 'Narážím sud' }).click();
  const kegDialog = page.getByRole('dialog');
  await kegDialog.getByLabel('Druh piva').selectOption({ label: 'Pivo 10°' });
  await kegDialog.getByLabel('Objem sudu v litrech').fill('50');
  await kegDialog.getByRole('button', { name: 'Potvrdit naražení' }).click();
  await expect(kegDialog).toBeHidden();

  const beer = page.getByRole('button', { name: /^Přidat Pivo 10°/ });
  await beer.click();
  await beer.click();
  await page.getByRole('button', { name: /^Přidat Klobása/ }).click();
  await expect(page.locator('.amount')).toHaveText(/140\sKč/);

  await page.getByRole('button', { name: '↶ Vrátit poslední' }).click();
  await expect(page.locator('.amount')).toHaveText(/80\sKč/);

  await page.reload();
  await expect(page.locator('.amount')).toHaveText(/80\sKč/);
  // undo po reloadu
  await page.getByRole('button', { name: '↶ Vrátit poslední' }).click();
  await expect(page.locator('.amount')).toHaveText(/40\sKč/);

  await page.getByRole('button', { name: 'K vyúčtování' }).click();
  await expect(page.getByRole('img', { name: 'QR Platba' }).locator('svg')).toBeVisible();
  await expect(page.getByText(/PINCES LHOTA \d+\.\d+\. TOMAS RIHA/)).toBeVisible();
  await page.getByRole('button', { name: 'Zaplaceno hotově' }).click();
  await expect(page.getByText('Zaplaceno hotově').first()).toBeVisible();
  await expect(page.locator('.pill.w')).toHaveText(/Zbývá 0\sKč/);
});

test('pokladna: počítadlo piv zahrne malé pivo a aktuální sud', async ({ page }) => {
  await newEvening(page);
  await page.getByRole('button', { name: '+ Položka' }).click();

  const name = page.getByLabel('Název položky').last();
  await name.fill('Pivo 10° malé');
  await name.blur();
  const group = page.getByLabel('Skupina sudu Pivo 10° malé');
  await group.fill('Pivo 10°');
  await group.blur();
  const serving = page.getByLabel('Objem porce piva Pivo 10° malé v mililitrech');
  await serving.fill('300');
  await serving.blur();

  await addPerson(page, 'Pepa');
  await page.getByRole('button', { name: 'Pokladna' }).click();
  await page.getByRole('button', { name: /^Přidat Pivo 10°, 40 Kč/ }).click();
  const warning = page.getByRole('dialog');
  await expect(warning.getByText('Pro „Pivo 10°“ není zaznamenaný aktuální sud.')).toBeVisible();
  await warning.getByRole('button', { name: 'Narážím sud a zapíšu pivo' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Druh piva').selectOption({ label: 'Pivo 10°' });
  await dlg.getByLabel('Objem sudu v litrech').fill('1');
  await dlg.getByRole('button', { name: 'Potvrdit naražení' }).click();
  await expect(dlg).toBeHidden();

  await page.getByRole('button', { name: /^Přidat Pivo 10° malé/ }).click();
  await page.getByRole('button', { name: /^Přidat Pivo 10° malé/ }).click();
  const capacityWarning = page.getByRole('dialog');
  await expect(capacityWarning.getByText(/překročí kapacitu aktuálního sudu/)).toBeVisible();
  await capacityWarning.getByRole('button', { name: 'Přidat ke stávajícímu' }).click();
  await expect(page.getByText('1 pivo a 2 malá piva', { exact: true })).toBeVisible();
  const beerStats = page.getByRole('region', { name: 'Pivní statistiky' });
  await expect(beerStats).toContainText('1 pivo a 2 malá piva z aktuálního sudu');
  await expect(beerStats).toContainText('vytočeno 1,1 l');
  await expect(beerStats).toContainText('Přetočeno 0,1 l');
  await page.getByRole('button', { name: 'Nastavení' }).click();
  await page.getByText('Historie sudů').click();
  await expect(page.locator('details')).toContainText('přetočeno 0,1 l');
});

test('turnaj tabulka: neplatné skóre nejde uložit, dohraje se', async ({ page }) => {
  await newEvening(page);
  for (const n of ['Pepa', 'Franta', 'Jirka']) await addPerson(page, n, true);
  await page.getByRole('button', { name: 'Turnaj' }).click();
  await page.getByRole('radio', { name: 'Podle pořadí' }).click();
  await page.getByRole('button', { name: 'Rozlosovat a začít' }).click();
  await expectPdfDownload(page, 'Stáhnout rozpis PDF');

  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Zapsat výsledek' }).click();
    const dlg = page.getByRole('dialog');
    const inputs = dlg.locator('.stp input');
    await inputs.nth(0).fill('11');
    await inputs.nth(1).fill('10');
    await expect(dlg.getByRole('button', { name: 'Uložit výsledek' })).toBeDisabled();
    await inputs.nth(1).fill('9');
    await inputs.nth(2).fill('11');
    await inputs.nth(3).fill('5');
    await expect(dlg.getByText(/Vítěz:/)).toBeVisible();
    await dlg.getByRole('button', { name: 'Uložit výsledek' }).click();
    await expect(dlg).toBeHidden();
  }
  await expect(page.getByText('Vítěz turnaje')).toBeVisible();
  await expectPdfDownload(page, 'Stáhnout výsledky PDF');
});

test('pavouk s 5 hráči a volnými losy dohraje do vítěze', async ({ page }) => {
  await newEvening(page);
  for (const n of ['A1', 'B2', 'C3', 'D4', 'E5']) await addPerson(page, n, true);
  await page.getByRole('button', { name: 'Turnaj' }).click();
  await page.getByRole('radio', { name: /Pavouk/ }).click();
  await expect(page.getByText('4 zápasů')).toBeVisible();
  await page.getByRole('radio', { name: 'Podle pořadí' }).click();
  await page.getByRole('button', { name: 'Rozlosovat a začít' }).click();
  await expect(page.getByText('volný los')).toHaveCount(3);
  await expectPdfDownload(page, 'Stáhnout rozpis PDF');

  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: 'Zapsat výsledek' }).click();
    const dlg = page.getByRole('dialog');
    const inputs = dlg.locator('.stp input');
    await inputs.nth(0).fill('11');
    await inputs.nth(2).fill('11');
    await dlg.getByRole('button', { name: 'Uložit výsledek' }).click();
    await expect(dlg).toBeHidden();
  }
  await expect(page.getByText('Vítěz turnaje')).toBeVisible();
  await expect(page.locator('aside h2')).toHaveText('A1');
  await expectPdfDownload(page, 'Stáhnout výsledky PDF');
});

test('večer lze smazat až po zadání přesného názvu', async ({ page }) => {
  await newEvening(page);
  await page.goto('/#/');
  const heading = await page.locator('.card.row h2').first().innerText();
  const eveningName = heading.split(' · ').slice(1).join(' · ');

  await page.getByRole('button', { name: 'Smazat' }).click();
  const dialog = page.getByRole('dialog');
  const deleteButton = dialog.getByRole('button', { name: 'Smazat celý večer' });
  await expect(deleteButton).toBeDisabled();
  await dialog.getByLabel('Název večera pro potvrzení').fill(eveningName);
  await expect(deleteButton).toBeEnabled();
  await deleteButton.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Zatím tu není žádný večer.')).toBeVisible();
});

test('PWA: manifest a offline po reloadu', async ({ page, context }) => {
  await page.goto('/');
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel=manifest]')?.getAttribute('href');
    return href ? (await fetch(href)).json() : null;
  });
  expect(manifest).toMatchObject({ name: 'Pinčes Lhota', theme_color: '#2E5E3B' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Večery' })).toBeVisible();
  await context.setOffline(false);
});

test('skupiny + pavouk: 6 hráčů, 2 skupiny, semifinále křížem, vítěz', async ({ page }) => {
  await newEvening(page);
  for (const n of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6']) await addPerson(page, n, true);
  await page.getByRole('button', { name: 'Turnaj' }).click();
  await addPerson(page, 'Opozdilec', false);
  await page.getByRole('radio', { name: /Skupiny \+ pavouk/ }).click();
  await expect(page.getByText('9 zápasů')).toBeVisible(); // 2× 3 ve skupinách + 2 SF + finále
  const tableCount = page.locator('input[aria-label="Počet stolů"]');
  await expect(tableCount).toHaveValue('2');
  await expect(page.getByText('Odhad turnaje: cca 1 h 15 min.')).toBeVisible();
  await tableCount.fill('1');
  await expect(page.getByText('Odhad turnaje: cca 2 h 15 min.')).toBeVisible();
  await tableCount.fill('2');
  await page.getByRole('button', { name: 'Rozlosovat a začít' }).click();
  await expect(page.getByRole('heading', { name: 'Skupina A' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skupina B' })).toBeVisible();
  const simultaneousMatches = page.locator('aside .card').filter({ hasText: 'Na řadě · současně na stolech' });
  await expect(simultaneousMatches.getByText(/^Stůl [12] · Skupina/)).toHaveCount(2);
  await expectPdfDownload(page, 'Stáhnout rozpis PDF');

  const playNext = async () => {
    await page.getByRole('button', { name: /Zapsat výsledek/ }).first().click();
    const dlg = page.getByRole('dialog');
    const inputs = dlg.locator('.stp input');
    await inputs.nth(0).fill('11');
    await inputs.nth(2).fill('11');
    await dlg.getByRole('button', { name: 'Uložit výsledek' }).click();
    await expect(dlg).toBeHidden();
  };
  await playNext();
  await page.getByRole('button', { name: 'Přidat hráče do turnaje' }).click();
  await page.getByRole('button', { name: 'Přidat do turnaje: Opozdilec' }).click();
  await expect(page.getByText('1 z 9')).toBeVisible();
  for (let i = 1; i < 9; i++) await playNext();

  await expect(page.getByText('Skupiny dohrány')).toBeVisible();
  await page.getByRole('button', { name: 'Vytvořit pavouka' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('A1–B2')).toBeVisible();
  await dlg.getByRole('button', { name: 'Vytvořit pavouka' }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByText('Semifinále').first()).toBeVisible();

  for (let i = 0; i < 3; i++) await playNext();
  await expect(page.getByText('Vítěz turnaje')).toBeVisible();
  await expectPdfDownload(page, 'Stáhnout výsledky PDF');

  await page.getByRole('navigation', { name: 'Hlavní navigace' }).getByRole('button', { name: 'Pokladna' }).click();
  const latePerson = page.locator('.list').getByRole('button', { name: /Opozdilec/ });
  await expect(latePerson).toBeVisible();
  await latePerson.click();
  await expect(page.locator('.amount')).toHaveText(/50\sKč/);
});
