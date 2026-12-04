const state = {
  balance: 0,
  peakBalance: 0,
  richUnlocked: false,
  millionaireUnlocked: false,
  investmentsUnlocked: false,
  investmentTutorialSeen: false,
  firstLemonTutorialSeen: false,
  juiceTutorialSeen: false,
  purchaseMode: 1,
  pigShares: 0,
  pigTokens: 0,
  duckShares: 0,
  duckTokens: 0,
  pataoRevealed: false,
  investmentWalletBalance: 0,
  resetCount: 0,
  resetReserve: 0,
  resetTutorialSeen: false,
  tokenTutorialSeen: false,
  tutorialsDisabled: false,
  baconBonusRemaining: 0,
  baconDebuffRemaining: 0,
  eggBonusRemaining: 0,
  eggDebuffRemaining: 0,
  log: [],
};
const initialState = JSON.parse(JSON.stringify(state));

const foods = [
  { id: 'lemon', name: 'Limão', image: 'assets/food/lemon.gif', evolvedName: 'Suco de limão', evolvedImage: 'assets/food/juice.gif', cost: 30, income: 2, evolveAt: 10 },
  { id: 'egg', name: 'Ovo', image: 'assets/food/egg.gif', evolvedName: 'Coxa de frango', evolvedImage: 'assets/food/chicken.gif', cost: 125, income: 4, evolveAt: 25 },
  { id: 'bacon', name: 'Bacon', image: 'assets/food/bacon.gif', evolvedName: 'Salsicha', evolvedImage: 'assets/food/sausage.gif', cost: 360, income: 12, evolveAt: 50 },
  { id: 'milk', name: 'Leite', image: 'assets/food/milk.gif', evolvedName: 'Carne', evolvedImage: 'assets/food/beef.gif', cost: 1500, income: 40, evolveAt: 100 },
  { id: 'golden-fish', name: 'Peixe de ouro', image: 'assets/food/golden-fish.gif', cost: 10000, income: 250, evolveAt: 0 },
];

for (const food of foods) {
  food.units = 0;
  food.evolved = false;
  food.elapsed = 0;
}
foods[0].units = 1;

const $ = (selector) => document.querySelector(selector);
const balanceEl = $('#balance');
const avatarEl = $('.avatar');
const dialog = $('#info-dialog');
const dialogContent = $('#dialog-content');
const foodGrid = $('#food-grid');
const tutorialLayer = $('#tutorial-layer');
const tutorialCard = $('#tutorial-card');
const moneyFormat = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumSignificantDigits: 3 });
const rateFormat = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumSignificantDigits: 3, maximumFractionDigits: 1 });
const maxFoodUnits = 1_000_000_000_000;
const maxBalance = 999_999_999_999_999;
const pacingScale = 0.5;
const gameTickMs = 20;
const shareCost = 500;
const shareIncome = 10;
const tokenCost = shareCost / 10;
const tokenIncome = shareIncome / 10;
const duckShareCost = 300;
const duckTokenCost = duckShareCost / 10;
const duckSharePromisedIncome = 3;
const duckTokenPromisedIncome = duckSharePromisedIncome / 10;
const pataoLossRate = 0.1;
let shareElapsed = 0;
let uiRefreshElapsed = 0;
let autosaveElapsed = 0;
let foodEventWaitElapsed = 0;
const activeFoodEvents = Object.create(null);
const foodEventOptions = {
  lemon: [
    { name: 'Safra farta', multiplier: 1.5, duration: 20000, good: true },
    { name: 'Onda de frio', multiplier: 0.5, duration: 15000, good: false },
  ],
  egg: [
    { name: 'Postura reforçada', multiplier: 1.5, duration: 20000, good: true },
    { name: 'Quebra de ovos', multiplier: 0.5, duration: 20000, good: false },
  ],
  bacon: [
    { name: 'Alta procura', multiplier: 1.5, duration: 20000, good: true },
    { name: 'Falta de ração', multiplier: 0.5, duration: 20000, good: false },
  ],
  milk: [
    { name: 'Boa temporada no laticínio', multiplier: 1.5, duration: 20000, good: true },
    { name: 'Lote de leite azedou', multiplier: 0.5, duration: 20000, good: false },
  ],
};
let activeTutorial = null;
let pendingInvestmentTutorial = false;
let purchaseInProgress = false;
let pendingEvolutionPurchase = null;
let tutorialDismissible = false;
let pendingBlockchainDialogue = false;
let investmentRiskDialogueShown = false;
let investmentProductGuideStage = 'idle';
let focusedInvestmentProduct = null;
let investmentSettlementRefresh = 0;
let pendingShareSales = [];
const saveKey = 'quinta-game-save-v1';

function saveGame() {
  try {
    state.balance = Number.isFinite(state.balance) ? Math.max(0, Math.min(maxBalance, state.balance)) : 0;
    state.resetReserve = Number.isFinite(state.resetReserve) ? Math.max(0, Math.min(maxBalance, state.resetReserve)) : 0;
    state.peakBalance = Number.isFinite(state.peakBalance) ? Math.max(state.balance, Math.min(maxBalance, state.peakBalance)) : state.balance;
    for (const food of foods) food.units = Math.max(0, Math.min(maxFoodUnits, Number(food.units) || 0));
    localStorage.setItem(saveKey, JSON.stringify({
      savedAt: Date.now(),
      state,
      foods: foods.map(({ id, units, evolved, elapsed }) => ({ id, units, evolved, elapsed })),
      pendingShareSales,
      shareElapsed,
    }));
  } catch {}
}

function loadGame() {
  let save;
  try { save = JSON.parse(localStorage.getItem(saveKey) || 'null'); } catch { return; }
  if (!save || typeof save !== 'object') return;

  for (const [key, value] of Object.entries(save.state || {})) {
    if (key in state && typeof value === typeof state[key]) state[key] = value;
  }
  state.balance = Number.isFinite(state.balance) ? Math.max(0, Math.min(maxBalance, state.balance)) : 0;
  state.resetReserve = Number.isFinite(state.resetReserve) ? Math.max(0, Math.min(maxBalance, state.resetReserve)) : 0;
  state.peakBalance = Number.isFinite(state.peakBalance) ? Math.max(state.balance, Math.min(maxBalance, state.peakBalance)) : state.balance;
  if (state.balance >= 500) state.investmentsUnlocked = true;
  for (const savedFood of save.foods || []) {
    const food = foods.find((item) => item.id === savedFood.id);
    if (!food) continue;
    food.units = Math.max(0, Math.min(maxFoodUnits, Number(savedFood.units) || 0));
    food.evolved = Boolean(savedFood.evolved);
    food.elapsed = Math.max(0, Number(savedFood.elapsed) || 0);
  }
  pendingShareSales = Array.isArray(save.pendingShareSales) ? save.pendingShareSales.filter((sale) => Number.isFinite(sale.amount) && Number.isFinite(sale.dueAt)) : [];
  shareElapsed = Math.max(0, Number(save.shareElapsed) || 0);

  const now = Date.now();
  const offlineSeconds = Math.max(0, (now - Number(save.savedAt || now)) / 1000);
  if (!offlineSeconds) return;

  const offlineFoodIncome = foods.reduce((sum, food) => {
    if (!food.units) return sum;
    const baseRate = food.units * food.income * (food.evolved ? 4 : 1)
      * foodSpeedMultiplier(food) * pacingScale * incomeMultiplier();
    const bonusKey = food.id === 'bacon' ? 'baconBonusRemaining' : food.id === 'egg' ? 'eggBonusRemaining' : null;
    const debuffKey = food.id === 'bacon' ? 'baconDebuffRemaining' : food.id === 'egg' ? 'eggDebuffRemaining' : null;
    const bonusSeconds = bonusKey ? Math.min(offlineSeconds, state[bonusKey] / 1000) : 0;
    const debuffSeconds = debuffKey ? Math.min(offlineSeconds, state[debuffKey] / 1000) : 0;
    return sum + baseRate * (offlineSeconds + bonusSeconds - debuffSeconds * 0.5);
  }, 0);
  state.balance += offlineFoodIncome;
  state.balance += state.pigTokens * tokenIncome * pacingScale * incomeMultiplier() * offlineSeconds;
  state.balance += state.duckTokens * duckTokenPromisedIncome * pataoYieldMultiplier() * pacingScale * incomeMultiplier() * offlineSeconds;
  state.balance += resetIncome() * offlineSeconds;
  state.investmentWalletBalance += (state.pigShares * shareIncome + state.duckShares * duckSharePromisedIncome * pataoYieldMultiplier())
    * pacingScale * incomeMultiplier() * offlineSeconds;
  for (let i = pendingShareSales.length - 1; i >= 0; i -= 1) {
    if (pendingShareSales[i].dueAt > now) continue;
    state.balance += pendingShareSales[i].amount;
    addLog('Venda de cotas liquidada enquanto você estava fora: R$ ' + moneyFormat.format(pendingShareSales[i].amount) + ' adicionados ao saldo.');
    pendingShareSales.splice(i, 1);
  }
  for (const effect of ['baconBonusRemaining', 'baconDebuffRemaining', 'eggBonusRemaining', 'eggDebuffRemaining']) {
    state[effect] = Math.max(0, state[effect] - offlineSeconds * 1000);
  }
  state.balance = Number.isFinite(state.balance) ? Math.max(0, Math.min(maxBalance, state.balance)) : 0;
  state.resetReserve = Number.isFinite(state.resetReserve) ? Math.max(0, Math.min(maxBalance, state.resetReserve)) : 0;
}
let recordDialogueShown = false;
let suppressNextInvestmentCloseDialogue = false;
const backgroundMusic = new Audio('assets/song/background.mp3');
backgroundMusic.loop = true;
function savedVolume(key, fallback) {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && localStorage.getItem(key) !== null ? Math.max(0, Math.min(1, value)) : fallback;
  } catch { return fallback; }
}
function saveVolume(key, value) {
  try { localStorage.setItem(key, String(value)); } catch {}
}
backgroundMusic.volume = savedVolume('quinta-music-volume', 0.07);
backgroundMusic.preload = 'auto';
const buttonClickSound = new Audio('assets/song/click.mp3');
buttonClickSound.volume = savedVolume('quinta-effects-volume', 0.33);
buttonClickSound.preload = 'auto';
let backgroundStarted = false;

function startBackgroundMusic() {
  if (backgroundStarted) return;
  backgroundMusic.play().then(() => {
    backgroundStarted = true;
  }).catch(() => {});
}

document.addEventListener('click', (event) => {
  startBackgroundMusic();
  if (!event.target.closest('button')) return;
  buttonClickSound.currentTime = 0;
  buttonClickSound.play().catch(() => {});
});

startBackgroundMusic();

function unitCost(food) {
  if (food.id === 'lemon') return food.units < 11 ? 1 : 30;
  return food.cost * (food.evolved ? 2 : 1);
}

function foodPurchaseCost(food, count) {
  if (food.id !== 'lemon') return count * unitCost(food);
  const discountedUnits = Math.min(count, Math.max(0, 11 - food.units));
  return discountedUnits + (count - discountedUnits) * 30;
}

function selectedFoodQuantity(food) {
  const remainingUnits = Math.max(0, maxFoodUnits - food.units);
  if (state.purchaseMode !== 'max') return Math.min(state.purchaseMode, remainingUnits);
  if (food.id !== 'lemon') return Math.min(remainingUnits, Math.floor(state.balance / unitCost(food)));
  const discountedUnits = Math.min(Math.max(0, 11 - food.units), Math.floor(state.balance));
  const remainingBalance = state.balance - discountedUnits;
  return Math.min(remainingUnits, discountedUnits + Math.floor(remainingBalance / 30));
}

function foodIncome(food) {
  const rate = food.income * (food.evolved ? 4 : 1);
  const eventMultiplier = activeFoodEvents[food.id]?.multiplier || 1;
  const investmentEffect = food.id === 'bacon'
    ? state.baconBonusRemaining > 0 ? 2 : state.baconDebuffRemaining > 0 ? 0.5 : 1
    : food.id === 'egg' ? state.eggBonusRemaining > 0 ? 2 : state.eggDebuffRemaining > 0 ? 0.5 : 1 : 1;
  const income = food.units * rate * eventMultiplier * investmentEffect * foodSpeedMultiplier(food) * pacingScale * incomeMultiplier();
  return Number.isFinite(income) ? Math.min(maxBalance, income) : maxBalance;
}

function foodSpeedMultiplier(food) {
  return 1 + Math.floor(food.units / 50) * 0.05;
}

function resetMultiplier() { return 1 + state.resetCount * 0.1; }
function progressionMultiplier() {
  if (!state.investmentsUnlocked) return 1;
  const milestones = Math.max(0, Math.log10(Math.max(500, state.peakBalance) / 500));
  return Math.max(0.25, 1 / (1 + milestones * 0.2));
}
function incomeMultiplier() { return resetMultiplier() * progressionMultiplier(); }
function resetIncome() { return state.resetReserve * 0.0001 * progressionMultiplier(); }
function pataoValueMultiplier() { return state.pataoRevealed ? 1 - pataoLossRate : 1; }
function pataoYieldMultiplier() { return state.pataoRevealed ? 1 - pataoLossRate : 1; }

function baseCycleDuration(food) { return food.evolved ? 500 : 1000; }

function cycleDuration(food) { return baseCycleDuration(food) / foodSpeedMultiplier(food); }

function totalIncome() {
  return foods.reduce((sum, food) => sum + foodIncome(food), 0);
}

let tutorialTarget = null;
let tutorialActionCallback = null;

function positionTutorialCard() {
  if (!tutorialTarget || tutorialLayer.hidden) return;
  const targetRect = tutorialTarget.getBoundingClientRect();
  const cardRect = tutorialCard.getBoundingClientRect();
  const left = Math.max(16, Math.min(window.innerWidth - cardRect.width - 16, targetRect.left + targetRect.width / 2 - cardRect.width / 2));
  const belowTop = targetRect.bottom + 14;
  const preferredTop = belowTop + cardRect.height < window.innerHeight - 12
    ? belowTop
    : Math.max(12, targetRect.top - cardRect.height - 14);
  const top = Math.max(12, Math.min(Math.max(12, window.innerHeight - cardRect.height - 12), preferredTop));
  tutorialCard.style.left = `${left}px`;
  tutorialCard.style.top = `${top}px`;
  tutorialCard.classList.remove('is-centered');
}

let tutorialPositionFrame = 0;
function scheduleTutorialCardPosition() {
  if (!tutorialTarget || tutorialLayer.hidden || tutorialPositionFrame) return;
  tutorialPositionFrame = requestAnimationFrame(() => {
    tutorialPositionFrame = 0;
    positionTutorialCard();
  });
}

window.addEventListener('scroll', scheduleTutorialCardPosition, true);
window.addEventListener('resize', scheduleTutorialCardPosition);

function showTutorial(key, targetSelector, title, message, actionLabel = '', actionCallback = null) {
  if (activeTutorial) return;
  activeTutorial = key;
  tutorialActionCallback = actionCallback;
  tutorialDismissible = actionLabel === 'Entendi';
  tutorialTarget = targetSelector ? $(targetSelector) : null;
  tutorialTarget?.classList.add('tutorial-highlight');
  $('#tutorial-title').textContent = title;
  $('#tutorial-copy').textContent = message;
  const actionButton = $('#tutorial-action');
  actionButton.textContent = actionLabel;
  actionButton.hidden = !actionLabel;
  tutorialLayer.hidden = false;
  updatePauseVisuals();
  if (tutorialTarget) {
    scheduleTutorialCardPosition();
  } else {
    tutorialCard.style.left = '50%';
    tutorialCard.style.top = '50%';
    tutorialCard.classList.add('is-centered');
  }
}

function closeTutorial() {
  const finishedTutorial = activeTutorial;
  tutorialTarget?.classList.remove('tutorial-highlight');
  tutorialTarget = null;
  tutorialActionCallback = null;
  tutorialDismissible = false;
  activeTutorial = null;
  tutorialLayer.hidden = true;
  if (tutorialPositionFrame) cancelAnimationFrame(tutorialPositionFrame);
  tutorialPositionFrame = 0;
  updatePauseVisuals();
  tutorialCard.classList.remove('is-centered');
  if (finishedTutorial === 'investment-unlock' && !state.tutorialsDisabled) {
    pendingBlockchainDialogue = true;
  }
}

const porcoOverlay = $('#porco-dialog-overlay');
const blockchainDialogueText = 'Raposo, imagine um livro onde todas as compras e vendas são registradas. Mas existe uma diferença: esse livro não fica guardado comigo. Vários computadores da rede ajudam a conferir e guardar os registros.\n\nIsso é a nossa blockchain! Assim, podemos verificar as transações e dificultar que alguém altere o histórico escondido.';
const investmentRiskText = 'Raposo, na nossa floresta, assim como no mundo dos humanos, os investimentos se dividem entre o cenário nacional e o internacional. Pela aba Investimentos, você pode explorar oportunidades daqui e de outros lugares, como a instituição do Sr. Porco, escolhendo entre Negócio, Cotas ou Tokens. Toda escolha envolve riscos: valores e rendimentos podem mudar, e talvez nem sempre seja a hora certa para investir. Pense bem antes de decidir.';
const investmentBusinessText = 'Você pode assumir o negócio inteiro, mas isso custa muito caro. Abra a aba Negócio para conferir.';
const investmentSharesText = 'Você não precisa assumir o negócio inteiro de uma vez. Na aba Cotas, pode adquirir cotas e aumentar sua participação na floresta aos poucos. Elas não dão propriedade sobre empresas reais.';
const investmentSharesProcessText = 'A venda de cotas passa por etapas de registro e conferência. É um processo mais burocrático e pode demorar um pouquinho mais: o valor leva 5 minutos para cair.';
const investmentGovernanceText = 'Ao alcançar 50% das cotas, você pode tomar decisões que criam eventos temporários: eles podem aumentar ou reduzir a produção.';
const investmentTokensText = 'Tokens são menores e mais baratos. Você pode comprar e vender a partir de 1 token, com venda imediata, mas eles não dão poder de decisão no negócio.';
const investmentTokensProcessText = 'Tokens são negociados por um processo virtual mais moderno e com menos burocracia. Por isso, a venda é imediata.';
const investmentTokenRiskText = 'Os eventos podem ajudar ou prejudicar os negócios, e investir envolve riscos tanto nacionalmente quanto internacionalmente. Ter um token não impede perdas, não garante que você conseguirá vendê-lo quando quiser e, sozinho, não prova que o ativo existe.';
const recordHistoryText = 'Raposo, aqui fica o histórico de toda a movimentação: compras e vendas de cotas ou tokens. Você pode consultar quando quiser o que aconteceu com seus investimentos.';

function showPorcoDialogue(message) {
  $('#porco-dialogue-copy').textContent = message;
  if (!porcoOverlay.open) porcoOverlay.showModal();
  updatePauseVisuals();
}

function closeInvestmentPanelForAction() {
  if (dialog.dataset.panel === 'investments') suppressNextInvestmentCloseDialogue = true;
  dialog.close();
}

function dismissPorcoDialogue() {
  const dismissedMessage = $('#porco-dialogue-copy').textContent;
  if (porcoOverlay.open) porcoOverlay.close();
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'risk' && dismissedMessage === investmentRiskText) {
    investmentProductGuideStage = 'business'; focusedInvestmentProduct = 'business'; openInvestments('pig', false, 'business'); showPorcoDialogue(investmentBusinessText); return;
  }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'business' && dismissedMessage === investmentBusinessText) { investmentProductGuideStage = 'await-business-click'; $('#dialog-content [data-product-tab="business"]')?.classList.add('tutorial-highlight'); return; }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'shares' && dismissedMessage === investmentSharesText) { investmentProductGuideStage = 'shares-process'; showPorcoDialogue(investmentSharesProcessText); return; }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'shares-process' && dismissedMessage === investmentSharesProcessText) { investmentProductGuideStage = 'await-shares-click'; $('#dialog-content [data-product-tab="shares"]')?.classList.add('tutorial-highlight'); return; }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'governance' && dismissedMessage === investmentGovernanceText) {
    investmentProductGuideStage = 'tokens'; focusedInvestmentProduct = 'tokens'; openInvestments('pig', false, 'tokens'); showPorcoDialogue(investmentTokensText); return;
  }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'tokens' && dismissedMessage === investmentTokensText) { investmentProductGuideStage = 'tokens-process'; showPorcoDialogue(investmentTokensProcessText); return; }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'tokens-process' && dismissedMessage === investmentTokensProcessText) { investmentProductGuideStage = 'await-tokens-click'; $('#dialog-content [data-product-tab="tokens"]')?.classList.add('tutorial-highlight'); return; }
  if (!state.tutorialsDisabled && investmentProductGuideStage === 'tokens-risk' && dismissedMessage === investmentTokenRiskText) { investmentProductGuideStage = 'done'; return; }
  if (dismissedMessage === blockchainDialogueText && !state.tutorialsDisabled && !recordDialogueShown) {
    window.setTimeout(() => showTutorial(
      'records-unlock',
      '.menu-button[data-panel="registro"]',
      'Registro desbloqueado!',
      'Clique em Registro para consultar o histórico das movimentações de cotas e tokens.'
    ), 0);
  }
}

$('#porco-dialogue-button').addEventListener('click', dismissPorcoDialogue);
porcoOverlay.addEventListener('close', updatePauseVisuals);
porcoOverlay.addEventListener('click', (event) => {
  if (event.target === porcoOverlay) dismissPorcoDialogue();
});

function updatePauseVisuals() {
  document.body.classList.toggle('game-paused', dialog.open || porcoOverlay.open || !tutorialLayer.hidden);
}

function maybeShowInvestmentTutorial() {
  if (state.tutorialsDisabled || !pendingInvestmentTutorial || activeTutorial || purchaseInProgress || state.investmentTutorialSeen) return;
  pendingInvestmentTutorial = false;
  state.investmentTutorialSeen = true;
  showTutorial(
    'investment-unlock',
    '.menu-button[data-panel="investimentos"]',
    'Investimentos desbloqueados!',
    'Clique no botão destacado para abrir a aba de Investimentos e conhecer as opções disponíveis.'
  );
}

function selectedQuantity(cost) {
  return state.purchaseMode === 'max' ? Math.floor(state.balance / cost) : state.purchaseMode;
}

function updateHud() {
  if (state.balance >= 10000) state.richUnlocked = true;
  if (state.balance >= 100000) state.millionaireUnlocked = true;
  state.peakBalance = Math.max(state.peakBalance, state.balance);
  if (state.balance >= 500 && !state.investmentsUnlocked) {
    state.investmentsUnlocked = true;
    pendingInvestmentTutorial = true;
  }
  balanceEl.textContent = moneyFormat.format(state.balance);
  avatarEl.src = state.millionaireUnlocked
    ? 'assets/profile/millionaire-fox.png'
    : state.richUnlocked ? 'assets/profile/rich-fox.png' : 'assets/profile/poor-fox.png';
  avatarEl.alt = state.millionaireUnlocked ? 'Retrato milionário do Raposo' : state.richUnlocked ? 'Retrato rico do Raposo' : 'Retrato do Raposo';
  $('#total-income').textContent = rateFormat.format(totalIncome());
  const ticker = $('#event-ticker');
  const messages = [];
  for (const [foodId, foodEvent] of Object.entries(activeFoodEvents)) {
    const food = foods.find((item) => item.id === foodId);
    if (food && foodEvent) messages.push(`${food.name.toLocaleUpperCase('pt-BR')} · ${foodEvent.name.toLocaleUpperCase('pt-BR')}: produção ${foodEvent.good ? 'aumentada em 50%' : 'reduzida em 50%'}.`);
  }
  if (state.baconBonusRemaining > 0) messages.push('SR. PORCO: produção de bacon dobrada por 1 minuto.');
  if (state.eggDebuffRemaining > 0) messages.push('PATÃO BONITO: produção de ovos reduzida em 50% por 30 segundos.');
  ticker.hidden = messages.length === 0;
  if (messages.length) {
    const message = messages.join('   •   ');
    const track = $('#event-ticker-text');
    track.textContent = message;
    track.dataset.copy = message;
  }
  const investmentsButton = $('.menu-button[data-panel="investimentos"]');
  investmentsButton.disabled = !state.investmentsUnlocked;
  $('.menu-button[data-panel="carteira"]').disabled = !state.investmentsUnlocked;
  $('.menu-button[data-panel="registro"]').disabled = !state.investmentsUnlocked;
  if (state.investmentsUnlocked) maybeShowInvestmentTutorial();
}

function renderFoods() {
  for (const food of foods) {
    let card = foodGrid.querySelector(`[data-food="${food.id}"]`);
    if (!card) {
      card = document.createElement('article');
      card.dataset.food = food.id;
      card.innerHTML = `<img class="food-image" loading="lazy"><div class="food-info"><div class="food-title-line"><h3 class="food-name"></h3><span class="unit-count"></span></div><p class="food-description"></p><strong class="food-rate"></strong><span class="evolution-progress"></span><span class="speed-bonus"></span><span class="food-event-note"></span></div><button class="purchase-button" type="button" data-buy-food="${food.id}"><span></span><small></small></button><div class="production-progress" aria-label="Progresso do próximo pagamento"><span></span></div>`;
      foodGrid.append(card);
    }

    const name = food.evolved ? food.evolvedName : food.name;
    const image = food.evolved ? food.evolvedImage : food.image;
    const quantity = selectedFoodQuantity(food);
    const totalCost = foodPurchaseCost(food, quantity);
    const rate = foodIncome(food);
    const unitRate = food.income * (food.evolved ? 4 : 1) * pacingScale * progressionMultiplier();
    const rateText = food.units === 0 ? `R$ ${rateFormat.format(unitRate)}/s por unidade` : `R$ ${rateFormat.format(rate)}/s total`;
    const speedLevel = Math.floor(food.units / 50);
    const foodEvent = activeFoodEvents[food.id];
    const progressEffect = foodEvent
      ? foodEvent.good ? 'is-buffed' : 'is-debuffed'
      : (food.id === 'bacon' && state.baconBonusRemaining > 0)
        ? 'is-buffed'
        : (food.id === 'egg' && state.eggDebuffRemaining > 0) ? 'is-debuffed' : '';
    const description = food.evolved ? `${food.evolvedName} · 2 vendas/s` : food.id === 'golden-fish' ? 'Raríssimo · investimento alto' : `Evolui para ${food.evolvedName} ao chegar a ${food.evolveAt} unidades`;
    const imageElement = card.querySelector('.food-image');
    if (imageElement.getAttribute('src') !== image) imageElement.setAttribute('src', image);
    imageElement.alt = name;
    card.className = `food-card ${food.units ? 'is-owned' : 'is-unowned'} ${food.evolved ? 'is-evolved' : ''}`;
    card.querySelector('.food-name').textContent = name;
    card.querySelector('.unit-count').textContent = `×${moneyFormat.format(food.units)}`;
    card.querySelector('.food-description').textContent = description;
    card.querySelector('.food-rate').textContent = rateText;
    const evolutionNote = card.querySelector('.evolution-progress');
    evolutionNote.textContent = food.evolveAt ? `${Math.min(food.units, food.evolveAt)}/${food.evolveAt} até ${food.evolvedName}` : 'Produção premium';
    const speedNote = card.querySelector('.speed-bonus');
    speedNote.textContent = speedLevel > 0 ? `Ritmo +${speedLevel * 5}% · a cada 50 unidades` : '';
    speedNote.style.display = speedLevel > 0 ? 'block' : 'none';
    const eventNote = card.querySelector('.food-event-note');
    eventNote.className = `food-event-note ${foodEvent ? foodEvent.good ? 'speed-bonus' : 'debuff-tag' : ''}`;
    eventNote.textContent = foodEvent ? `${foodEvent.name.toLocaleUpperCase('pt-BR')} · ${foodEvent.good ? '+50%' : '−50%'}` : '';
    eventNote.style.display = foodEvent ? 'block' : 'none';
    const action = quantity > 0 ? `Comprar ×${quantity}` : `Comprar ×${state.purchaseMode === 'max' ? 'MÁX' : state.purchaseMode}`;
    const button = card.querySelector('.purchase-button');
    button.querySelector('span').textContent = action;
    button.querySelector('small').textContent = quantity > 0 ? `R$ ${moneyFormat.format(totalCost)}` : 'Saldo insuficiente';
    button.disabled = quantity < 1 || state.balance < totalCost;
    const progress = card.querySelector('.production-progress');
    progress.className = `production-progress ${food.units ? 'is-active' : ''} ${progressEffect}`;
    const progressFill = progress.firstElementChild;
    progressFill.style.setProperty('--cycle', `${cycleDuration(food)}ms`);
    progressFill.style.setProperty('--progress-delay', `-${Math.floor(food.elapsed / foodSpeedMultiplier(food))}ms`);
  }
}

function updatePurchaseButtons() {
  for (const food of foods) {
    const button = $(`[data-buy-food="${food.id}"]`);
    if (!button) continue;
    const quantity = selectedFoodQuantity(food);
    const totalCost = foodPurchaseCost(food, quantity);
    button.querySelector('span').textContent = `Comprar ×${quantity || (state.purchaseMode === 'max' ? 'MÁX' : state.purchaseMode)}`;
    button.querySelector('small').textContent = quantity > 0 ? `R$ ${moneyFormat.format(totalCost)}` : 'Saldo insuficiente';
    button.disabled = quantity < 1 || state.balance < totalCost;
  }
  updateInvestmentButton();
}

function updateInvestmentButton() {
  if (!dialog.open || dialog.dataset.panel !== 'investments') return;
  const button = $('#buy-pig-shares');
  if (!button) return;
  const quantity = Math.min(selectedQuantity(shareCost), Math.max(0, 100 - state.pigShares));
  const totalCost = quantity * shareCost;
  const quantityLabel = quantity || (state.purchaseMode === 'max' ? 'MÁX' : state.purchaseMode);
  button.textContent = `Comprar ×${quantityLabel} · R$ ${moneyFormat.format(totalCost)}`;
  button.disabled = quantity < 1 || state.balance < totalCost;
  const tokenButton = $('#buy-pig-tokens');
  if (tokenButton) {
    const tokenQuantity = Math.min(selectedQuantity(tokenCost), Math.max(0, 1000 - state.pigTokens));
    const tokenTotal = tokenQuantity * tokenCost;
    tokenButton.textContent = `Comprar ×${tokenQuantity || (state.purchaseMode === 'max' ? 'MÁX' : state.purchaseMode)} · R$ ${moneyFormat.format(tokenTotal)}`;
    tokenButton.disabled = tokenQuantity < 1 || state.balance < tokenTotal;
  }
}

function addLog(message) {
  const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  state.log.unshift(`${time} — ${message}`);
  state.log = state.log.slice(0, 20);
}

function renderAll() {
  updateHud();
  renderFoods();
}

function updatePurchaseMode() {
  const button = $('#purchase-mode');
  const label = state.purchaseMode === 'max' ? 'MÁX' : `${state.purchaseMode}x`;
  button.textContent = label;
  button.setAttribute('aria-label', `Quantidade comprada por clique: ${label}. Clique para alterar.`);
}

function showPanel(title, body) {
  dialog.dataset.panel = '';
  dialogContent.innerHTML = `<h2>${title}</h2>${body}`;
  if (!dialog.open) dialog.showModal();
  updatePauseVisuals();
}

function openWallet() {
  const holdings = [];
  if (state.pigShares || state.duckShares) holdings.push(`<section><h3 class="panel-subtitle">Cotas tradicionais</h3>${state.pigShares ? `<div class="wallet-investment"><strong>Fundo do Sr. Porco</strong><span>${state.pigShares} cota(s) · valor investido: R$ ${moneyFormat.format(state.pigShares * shareCost)}</span><span>Rendimento: R$ ${rateFormat.format(state.pigShares * shareIncome * pacingScale * incomeMultiplier())}/s</span></div>` : ''}${state.duckShares ? `<div class="wallet-investment"><strong>Patão Bonito</strong><span>${state.duckShares} cota(s) · valor atual: R$ ${moneyFormat.format(Math.floor(state.duckShares * duckShareCost * pataoValueMultiplier()))}</span></div>` : ''}</section>`);
  if (state.pigTokens || state.duckTokens) holdings.push(`<section><h3 class="panel-subtitle">Tokens</h3>${state.pigTokens ? `<div class="wallet-investment"><strong>Fundo do Sr. Porco</strong><span>${state.pigTokens} token(s) · rendimento direto: R$ ${rateFormat.format(state.pigTokens * tokenIncome * pacingScale * incomeMultiplier())}/s</span></div>` : ''}${state.duckTokens ? `<div class="wallet-investment"><strong>Patão Bonito</strong><span>${state.duckTokens} token(s) · valor atual: R$ ${moneyFormat.format(Math.floor(state.duckTokens * duckTokenCost * pataoValueMultiplier()))}</span></div>` : ''}</section>`);
  showPanel('Carteira', `<p>Saldo da conta: <strong>R$ <span id="wallet-cash">${moneyFormat.format(state.balance)}</span></strong></p><div class="wallet-investment"><strong>Rendimento pendente das cotas</strong><span>R$ <b id="wallet-pending">${moneyFormat.format(state.investmentWalletBalance)}</b></span><button class="modal-action" id="redeem-investment" type="button" ${state.investmentWalletBalance < 1 ? 'disabled' : ''}>Resgatar</button></div>${holdings.join('')}<div class="concept">Cotas: rendimentos ficam guardados até você resgatar. Tokens: rendimentos caem direto no saldo da conta.</div>`);
  dialog.dataset.panel = 'wallet';
  $('#redeem-investment').addEventListener('click', () => {
    const amount = state.investmentWalletBalance;
    if (amount < 1) return;
    state.balance += amount;
    state.investmentWalletBalance = 0;
    addLog(`Resgatou R$ ${moneyFormat.format(amount)} de rendimentos para a conta.`);
    updateHud();
    updatePurchaseButtons();
    dialog.close();
    openWallet();
  });
}

function openRecord() {
  const entries = state.log.map((entry) => `<li>${entry}</li>`);
  showPanel('Registro', `<p>Histórico de compras e resgates de investimentos.</p><ul class="panel-list record-list">${entries.length ? entries.join('') : '<li>Nenhuma operação de investimento registrada ainda.</li>'}</ul>`);
}

function openInvestments(selectedOffer = 'pig', openedFromMenu = false, selectedProduct = 'shares') {
  const quantity = Math.min(selectedQuantity(shareCost), Math.max(0, 100 - state.pigShares));
  const totalCost = quantity * shareCost;
  const tokenQuantity = Math.min(selectedQuantity(tokenCost), Math.max(0, 1000 - state.pigTokens));
  const tokenTotal = tokenQuantity * tokenCost;
  const duckQuantity = selectedQuantity(duckShareCost);
  const duckTotal = duckQuantity * duckShareCost;
  const duckTokenQuantity = selectedQuantity(duckTokenCost);
  const duckTokenTotal = duckTokenQuantity * duckTokenCost;
  const wholeBusinessCost = 50000;
  const duckYieldMultiplier = pataoYieldMultiplier() * pacingScale * incomeMultiplier();
  const quantityLabel = (value) => value || (state.purchaseMode === 'max' ? 'MÁX' : state.purchaseMode);
  const buyButton = (id, value, amount, disabled) =>
    '<button class="modal-action investment-buy" id="' + id + '" type="button" ' + (disabled ? 'disabled' : '') + '>Comprar ×' + quantityLabel(value) + ' · R$ ' + moneyFormat.format(amount) + '</button>';

  const pigOffer = '<section class="investment-offer" role="tabpanel">' +
    '<div class="investor-card investment-hero"><div><span class="investor-kicker">FUNDO DO SR. PORCO</span><h3>Negócio de bacon</h3>' +
    '<p>Um negócio da nossa floresta, administrado pelo Sr. Porco.</p></div></div>' +
    '<div class="investment-product-tabs" role="tablist" aria-label="Tipo de investimento">' +
    '<button class="investment-product-tab ' + (selectedProduct === 'shares' ? 'is-selected' : '') + '" data-product-tab="shares" type="button"><span class="investment-product-label"><strong>Cotas</strong><small>Venda em 5 min</small></span></button>' +
    '<button class="investment-product-tab ' + (selectedProduct === 'tokens' ? 'is-selected' : '') + '" data-product-tab="tokens" type="button"><span class="investment-product-label"><strong>Tokens</strong><small>Venda imediata</small></span></button>' +
    '<button class="investment-product-tab ' + (selectedProduct === 'business' ? 'is-selected' : '') + '" data-product-tab="business" type="button"><span class="investment-product-label"><strong>Negócio</strong><small>Assuma 100%</small></span></button></div>' +
    '<div class="investment-options">' +
    '<article class="investment-option share-option"><span class="investment-type">COTA DO NEGÓCIO</span>' +
    '<strong class="investment-price">R$ ' + moneyFormat.format(shareCost) + '</strong>' +
    '<p>R$ ' + rateFormat.format(shareIncome * pacingScale * incomeMultiplier()) + '/s por cota. Rendimento guardado na carteira.</p>' +
    '<span class="investment-owned">Na carteira: ' + state.pigShares + ' cota(s)</span>' +
    buyButton('buy-pig-shares', quantity, totalCost, quantity < 1 || state.balance < totalCost) + '</article>' +
    '<article class="investment-option token-option"><span class="investment-type">TOKEN · 1/10 DE COTA</span>' +
    '<strong class="investment-price">R$ ' + moneyFormat.format(tokenCost) + '</strong>' +
    '<p>R$ ' + rateFormat.format(tokenIncome * pacingScale * incomeMultiplier()) + '/s por token. Rendimento direto na conta.</p>' +
    '<span class="investment-owned">Na carteira: ' + state.pigTokens + ' token(s)</span>' +
    buyButton('buy-pig-tokens', tokenQuantity, tokenTotal, tokenQuantity < 1 || state.balance < tokenTotal) + '</article></div>' +
    '<div class="whole-business-buy"><span><strong>NEGÓCIO</strong><small>Assuma o negócio inteiro.</small></span>' + buyButton('buy-pig-business', 1, wholeBusinessCost, state.balance < wholeBusinessCost || state.pigShares > 0 || state.pigTokens > 0) + '</div>' +
    '<div class="investment-note"><strong>Regras do jogo</strong><span>Cotas: venda após 5 minutos; exige pelo menos 10% do total.</span><span>Tokens: venda imediata a partir de 1 unidade; sem decisões.</span><span>Esses negócios existem só no jogo: não representam ativos ou propriedade reais, nem garantem ganhos.</span></div>' +
    (state.pigShares || state.pigTokens ? '<div class="investment-sell-box"><strong>Vender cotas ou tokens</strong><div class="sell-controls"><input id="sell-pig-shares-quantity" type="number" min="10" max="' + state.pigShares + '" value="10" ' + (state.pigShares < 10 ? 'disabled' : '') + '><button id="sell-pig-shares" class="modal-action sell-investment" type="button" ' + (state.pigShares < 10 ? 'disabled' : '') + '>Vender cotas · recebe em 5 min</button></div><div class="sell-controls"><input id="sell-pig-tokens-quantity" type="number" min="1" max="' + state.pigTokens + '" value="1" ' + (state.pigTokens < 1 ? 'disabled' : '') + '><button id="sell-pig-tokens" class="modal-action sell-investment" type="button" ' + (state.pigTokens < 1 ? 'disabled' : '') + '>Vender tokens · imediato</button></div></div>' : '') +
    (pendingShareSales.length ? '<div class="pending-settlements"><strong>VENDAS DE COTAS A LIQUIDAR</strong>' + pendingShareSales.map((sale, index) => '<div class="pending-settlement"><span>R$ ' + moneyFormat.format(sale.amount) + '</span><time id="sale-countdown-' + index + '">' + Math.max(0, Math.ceil((sale.dueAt - Date.now()) / 1000)) + ' s</time></div>').join('') + '</div>' : '') +
    (state.pigShares >= 50 ? '<div class="governance-controls"><div><strong>DECISÕES DO NEGÓCIO</strong><span>Você tem ' + state.pigShares + '% das cotas e pode influenciar a produção.</span></div><div class="governance-actions"><button class="modal-action" id="decision-bacon-bonus" type="button">Expandir · bacon ×2 por 1 min</button><button class="modal-action governance-risk-action" id="decision-bacon-debuff" type="button">Conter custos · bacon −50% por 30 s</button></div></div>' : '<div class="governance-controls"><div><strong>GOVERNANÇA</strong><span>' + state.pigShares + '/50 cotas para desbloquear decisões (50% do negócio).</span><progress max="50" value="' + Math.min(50,state.pigShares) + '"></progress></div></div>') + '</section>';

  const pataoDisclosure = state.pataoRevealed
    ? '<div class="concept patao-reveal"><strong>Queda no investimento!</strong> Eram ovos de cisne, vendidos como ovos de pato. O investimento perdeu 10% do valor e do rendimento.</div>'
    : '';
  const pataoPortfolioValue = Math.floor((state.duckShares * duckShareCost + state.duckTokens * duckTokenCost) * pataoValueMultiplier());
  const pataoOffer = '<section class="investment-offer" role="tabpanel">' +
    '<div class="investor-card patao-card investment-hero"><div><span class="investor-kicker">OPORTUNIDADE DE INVESTIMENTO</span><h3>Patão Bonito</h3>' +
    '<p>Ovos premium de patos ornamentais.</p></div></div>' +
    (state.duckShares || state.duckTokens ? '<div class="investment-position">Sua posição: R$ ' + moneyFormat.format(pataoPortfolioValue) +
      (state.pataoRevealed ? ' · perda de R$ ' + moneyFormat.format(Math.floor((state.duckShares * duckShareCost + state.duckTokens * duckTokenCost) * pataoLossRate)) : '') + '</div>' : '') +
    '<div class="investment-options">' +
    '<article class="investment-option"><span class="investment-type">COTA DO NEGÓCIO</span>' +
    '<strong class="investment-price">R$ ' + moneyFormat.format(duckShareCost) + '</strong>' +
    '<p>' + (state.pataoRevealed ? 'Rendimento atual' : 'Rendimento prometido') + ': R$ ' + rateFormat.format(duckSharePromisedIncome * duckYieldMultiplier) + '/s. Guardado na carteira.</p>' +
    '<span class="investment-owned">Na carteira: ' + state.duckShares + ' cota(s)</span>' +
    buyButton('buy-duck-shares', duckQuantity, duckTotal, duckQuantity < 1 || state.balance < duckTotal) + '</article>' +
    '<article class="investment-option token-option"><span class="investment-type">TOKEN · 1/10 DE COTA</span>' +
    '<strong class="investment-price">R$ ' + moneyFormat.format(duckTokenCost) + '</strong>' +
    '<p>' + (state.pataoRevealed ? 'Rendimento atual' : 'Rendimento prometido') + ': R$ ' + rateFormat.format(duckTokenPromisedIncome * duckYieldMultiplier) + '/s. Direto na conta.</p>' +
    '<span class="investment-owned">Na carteira: ' + state.duckTokens + ' token(s)</span>' +
    buyButton('buy-duck-tokens', duckTokenQuantity, duckTokenTotal, duckTokenQuantity < 1 || state.balance < duckTokenTotal) + '</article></div>' +
    (state.duckShares >= 50 ? '<div class="governance-controls"><div><strong>DECISÕES DO NEGÓCIO</strong><span>Você tem ' + state.duckShares + '% das cotas e pode influenciar a produção de ovos.</span></div><div class="governance-actions"><button class="modal-action" id="decision-egg-bonus" type="button">Expandir · ovos ×2 por 1 min</button><button class="modal-action governance-risk-action" id="decision-egg-debuff" type="button">Conter custos · ovos −50% por 30 s</button></div></div>' : '<div class="governance-controls"><div><strong>GOVERNANÇA</strong><span>' + state.duckShares + '/50 cotas para desbloquear decisões (50% do negócio).</span><progress max="50" value="' + Math.min(50,state.duckShares) + '"></progress></div></div>') +
    pataoDisclosure + '</section>';

  const body = '<div class="investment-picker" role="tablist" aria-label="Escolha um investidor">' +
    '<button class="investment-choice ' + (selectedOffer === 'pig' ? 'is-selected' : '') + '" type="button" role="tab" aria-selected="' + (selectedOffer === 'pig') + '" data-investment-tab="pig"><img src="assets/character/srporco.png" alt=""><span><strong>Sr. Porco</strong><small>' + state.pigShares + ' cotas · ' + state.pigTokens + ' tokens</small></span></button>' +
    '<button class="investment-choice patao-choice ' + (selectedOffer === 'patao' ? 'is-selected' : '') + '" type="button" role="tab" aria-selected="' + (selectedOffer === 'patao') + '" data-investment-tab="patao"><img src="assets/character/pataobonito.png" alt=""><span><strong>Patão Bonito</strong><small>' + state.duckShares + ' cotas · ' + state.duckTokens + ' tokens</small></span></button></div>' +
    (selectedOffer === 'patao' ? pataoOffer : pigOffer);

  showPanel('Investimentos', body);
  dialog.dataset.panel = 'investments';
  dialog.dataset.investmentProduct = selectedProduct;
  dialog.querySelectorAll('[data-product-tab]').forEach((tab) => {
    if (focusedInvestmentProduct === tab.dataset.productTab && investmentProductGuideStage.startsWith('await-')) tab.classList.add('tutorial-highlight');
    tab.addEventListener('click', () => {
      const product = tab.dataset.productTab;
      const requiredProduct = investmentProductGuideStage === 'await-business-click' ? 'business'
        : investmentProductGuideStage === 'await-shares-click' ? 'shares'
          : investmentProductGuideStage === 'await-tokens-click' ? 'tokens' : null;
      if (requiredProduct && product !== requiredProduct) return;
      if (investmentProductGuideStage === 'await-business-click' && product === 'business') {
        investmentProductGuideStage = 'shares'; focusedInvestmentProduct = 'shares'; openInvestments(selectedOffer, false, 'shares'); showPorcoDialogue(investmentSharesText); return;
      }
      if (investmentProductGuideStage === 'await-shares-click' && product === 'shares') {
        investmentProductGuideStage = 'governance'; focusedInvestmentProduct = 'shares'; openInvestments(selectedOffer, false, 'shares'); showPorcoDialogue(investmentGovernanceText); return;
      }
      const showTokenRiskDialogue = investmentProductGuideStage === 'await-tokens-click' && product === 'tokens';
      if (showTokenRiskDialogue) investmentProductGuideStage = 'tokens-risk';
      openInvestments(selectedOffer, false, product);
      if (showTokenRiskDialogue) showPorcoDialogue(investmentTokenRiskText);
    });
  });
  if (openedFromMenu && !investmentRiskDialogueShown) {
    investmentRiskDialogueShown = true;
    investmentProductGuideStage = 'risk';
    showPorcoDialogue(investmentRiskText);
  }
  updateInvestmentButton();
  dialogContent.querySelectorAll('[data-investment-tab]').forEach((tab) => {
    tab.addEventListener('click', () => openInvestments(tab.dataset.investmentTab, false, 'shares'));
  });

  $('#buy-pig-business')?.addEventListener('click', () => {
    if (state.balance < wholeBusinessCost || state.pigShares > 0 || state.pigTokens > 0) return;
    state.balance -= wholeBusinessCost;
    state.pigShares = 100;
    addLog('Comprou o negócio inteiro do Fundo do Sr. Porco por R$ ' + moneyFormat.format(wholeBusinessCost) + '.');
    renderAll(); closeInvestmentPanelForAction(); openInvestments(selectedOffer, false, 'business');
  });
  $('#sell-pig-shares')?.addEventListener('click', () => {
    const input = $('#sell-pig-shares-quantity');
    const count = Math.floor(Number(input?.value));
    if (!Number.isFinite(count) || count < 10 || count > state.pigShares) return;
    state.pigShares -= count;
    pendingShareSales.push({ amount: count * shareCost, dueAt: Date.now() + 5 * 60 * 1000 });
    addLog('Solicitou venda de ' + count + ' cotas. R$ ' + moneyFormat.format(count * shareCost) + ' cairão na conta em 5 minutos.');
    renderAll(); closeInvestmentPanelForAction(); openInvestments(selectedOffer, false, selectedProduct);
  });
  $('#sell-pig-tokens')?.addEventListener('click', () => {
    const count = Math.floor(Number($('#sell-pig-tokens-quantity')?.value));
    if (!Number.isFinite(count) || count < 1 || count > state.pigTokens) return;
    state.pigTokens -= count; state.balance += count * tokenCost;
    addLog('Vendeu ' + count + ' token(s) por R$ ' + moneyFormat.format(count * tokenCost) + '.');
    renderAll(); closeInvestmentPanelForAction(); openInvestments(selectedOffer, false, selectedProduct);
  });
  $('#decision-bacon-bonus')?.addEventListener('click', () => { state.baconBonusRemaining = 60000; state.baconDebuffRemaining = 0; addLog('Decisão: expansão do bacon, produção dobrada por 1 minuto.'); renderAll(); openInvestments(selectedOffer, false, selectedProduct); });
  $('#decision-bacon-debuff')?.addEventListener('click', () => { state.baconDebuffRemaining = 30000; state.baconBonusRemaining = 0; addLog('Decisão: contenção de custos, produção de bacon reduzida por 30 segundos.'); renderAll(); openInvestments(selectedOffer, false, selectedProduct); });
  $('#decision-egg-bonus')?.addEventListener('click', () => { state.eggBonusRemaining = 60000; state.eggDebuffRemaining = 0; addLog('Decisão: expansão dos ovos, produção dobrada por 1 minuto.'); renderAll(); openInvestments(selectedOffer, false, selectedProduct); });
  $('#decision-egg-debuff')?.addEventListener('click', () => { state.eggDebuffRemaining = 30000; state.eggBonusRemaining = 0; addLog('Decisão: contenção de custos, produção de ovos reduzida por 30 segundos.'); renderAll(); openInvestments(selectedOffer, false, selectedProduct); });

  $('#buy-pig-shares')?.addEventListener('click', () => {
    const count = Math.min(selectedQuantity(shareCost), Math.max(0, 100 - state.pigShares));
    const amount = count * shareCost;
    if (!count || amount > state.balance) return;
    state.balance -= amount;
    state.pigShares += count;
    addLog('Comprou ' + count + ' cota(s) do Fundo do Sr. Porco por R$ ' + moneyFormat.format(amount) + '.');
    renderAll();
    closeInvestmentPanelForAction();
    openInvestments(selectedOffer);
  });
  $('#buy-pig-tokens')?.addEventListener('click', () => {
    const count = Math.min(selectedQuantity(tokenCost), Math.max(0, 1000 - state.pigTokens));
    const amount = count * tokenCost;
    if (!count || amount > state.balance) return;
    state.balance -= amount;
    state.pigTokens += count;
    addLog('Comprou ' + count + ' token(s) do Fundo do Sr. Porco por R$ ' + moneyFormat.format(amount) + '.');
    if (!state.tokenTutorialSeen && !state.tutorialsDisabled) {
      state.tokenTutorialSeen = true;
      state.resetTutorialSeen = true;
      renderAll();
      closeInvestmentPanelForAction();
      showTutorial('token-ease', null, 'Token comprado!', 'Seu token representa uma parte do mesmo investimento. Os rendimentos proporcionais entram direto na conta: sem saldo pendente e sem precisar resgatar.', 'Entendi');
      return;
    }
    renderAll();
    closeInvestmentPanelForAction();
    openInvestments(selectedOffer);
  });
  const buyPatao = (kind) => {
    const isToken = kind === 'token';
    const cost = isToken ? duckTokenCost : duckShareCost;
    const count = selectedQuantity(cost);
    const amount = count * cost;
    if (!count || amount > state.balance) return;
    const firstPurchase = !state.pataoRevealed;
    state.balance -= amount;
    state.eggDebuffRemaining = 30000;
    if (isToken) state.duckTokens += count;
    else state.duckShares += count;
    addLog('Comprou ' + count + ' ' + (isToken ? 'token(s)' : 'cota(s)') + ' do Patão Bonito por R$ ' + moneyFormat.format(amount) + '.');
    addLog('Debuff temporário: produção de ovos reduzida em 50% por 30 segundos.');
    if (firstPurchase) {
      state.pataoRevealed = true;
      addLog('Descobriu que os ovos do Patão eram de cisne; o investimento perdeu 10% do valor.');
    }
    renderAll();
    closeInvestmentPanelForAction();
    if (firstPurchase) {
      showTutorial('patao-fraud', null, 'Queda no investimento!', 'Você descobriu que o Patão Bonito enganava seus clientes, vendendo ovos de cisne como se fossem de pato. Eles ficaram desapontados e perderam a confiança no negócio, desvalorizando suas cotas e tokens em 10%. O rendimento também diminuiu; a desvalorização aparece na sua carteira.', 'Entendi');
    } else {
      openInvestments(selectedOffer);
    }
  };
  $('#buy-duck-shares')?.addEventListener('click', () => buyPatao('share'));
  $('#buy-duck-tokens')?.addEventListener('click', () => buyPatao('token'));
}
function openReset() {
  const businessValue = foods.reduce((sum, food) => {
    const ownedUnits = Math.max(0, food.units - (food.id === 'lemon' ? 1 : 0));
    return sum + ownedUnits * food.cost * (food.evolved ? 2 : 1);
  }, 0);
  const investmentValue = state.pigShares * shareCost + state.pigTokens * tokenCost
    + Math.floor((state.duckShares * duckShareCost + state.duckTokens * duckTokenCost) * pataoValueMultiplier());
  const pendingSaleValue = pendingShareSales.reduce((sum, sale) => sum + sale.amount, 0);
  const saleValue = Math.min(maxBalance, Math.floor(businessValue + investmentValue + state.investmentWalletBalance + pendingSaleValue));
  const totalReserve = Math.min(maxBalance, state.resetReserve + saleValue);
  showPanel('Reset', `<div class="wallet-investment"><strong>Legado guardado</strong><span>Capital rendendo: R$ ${moneyFormat.format(state.resetReserve)}</span><span>Renda passiva atual: R$ ${rateFormat.format(resetIncome())}/s</span><span>Multiplicador dos negócios: ×${resetMultiplier().toFixed(1)}</span><span>Resets: ${state.resetCount}</span></div><p>Ao resetar, seus negócios, cotas e tokens são convertidos em capital de legado. A fazenda recomeça do zero, mas esse capital fica guardado e rende, enquanto cada reset fortalece todos os negócios em 10%.</p><p>Venda estimada desta fazenda: <strong>R$ ${moneyFormat.format(saleValue)}</strong></p><button class="modal-action" id="confirm-reset" type="button" ${saleValue < 1 ? 'disabled' : ''}>Converter tudo e resetar</button><div class="concept">O legado rende 0,01% por segundo. Você também recebe +10% de produção por reset. Os tutoriais não voltarão após o primeiro reset.</div>`);
  $('#confirm-reset').addEventListener('click', () => {
    if (saleValue < 1) return;
    state.resetReserve = totalReserve;
    state.resetCount += 1;
    state.balance = 0;
    state.pigShares = 0;
    state.pigTokens = 0;
    state.duckShares = 0;
    state.duckTokens = 0;
    state.investmentWalletBalance = 0;
    pendingShareSales = [];
    state.investmentsUnlocked = false;
    state.richUnlocked = false;
    state.millionaireUnlocked = false;
    state.tutorialsDisabled = true;
    state.firstLemonTutorialSeen = true;
    state.juiceTutorialSeen = true;
    state.investmentTutorialSeen = true;
    foods.forEach((food) => { food.units = 0; food.evolved = false; food.elapsed = 0; });
    foods[0].units = 1;
    renderAll();
    updatePurchaseButtons();
    dialog.close();
  });
}

function openSettings() {
  const musicPercent = Math.round(backgroundMusic.volume * 100);
  const effectsPercent = Math.round(buttonClickSound.volume * 100);
  showPanel('Configurações', `<div class="audio-setting"><label for="music-volume">Música de fundo <output id="music-volume-value">${musicPercent}%</output></label><input id="music-volume" type="range" min="0" max="100" value="${musicPercent}" aria-label="Volume da música de fundo"></div><div class="audio-setting"><label for="effects-volume">Sons dos botões <output id="effects-volume-value">${effectsPercent}%</output></label><input id="effects-volume" type="range" min="0" max="100" value="${effectsPercent}" aria-label="Volume dos sons dos botões"></div><div class="concept">Os volumes ficam salvos neste navegador.</div>`);
  const restartButton = document.createElement('button');
  restartButton.className = 'modal-action restart-button';
  restartButton.id = 'restart-game';
  restartButton.type = 'button';
  restartButton.textContent = 'Recomeçar do zero';
  dialogContent.append(restartButton);
  restartButton.addEventListener('click', confirmRestart);
  $('#music-volume').addEventListener('input', (event) => {
    const volume = Number(event.currentTarget.value) / 100;
    backgroundMusic.volume = volume;
    $('#music-volume-value').value = `${event.currentTarget.value}%`;
    $('#music-volume-value').textContent = `${event.currentTarget.value}%`;
    saveVolume('quinta-music-volume', volume);
  });
  $('#effects-volume').addEventListener('input', (event) => {
    const volume = Number(event.currentTarget.value) / 100;
    buttonClickSound.volume = volume;
    $('#effects-volume-value').value = `${event.currentTarget.value}%`;
    $('#effects-volume-value').textContent = `${event.currentTarget.value}%`;
    saveVolume('quinta-effects-volume', volume);
  });
}

function confirmRestart() {
  showPanel('Recomeçar do zero?', '<p>Todo o progresso desta fazenda será apagado. Esta ação não pode ser desfeita.</p><div class="restart-actions"><button class="modal-action" id="cancel-restart" type="button">Continuar jogando</button><button class="modal-action" id="confirm-restart" type="button">Apagar progresso</button></div>');
  dialog.dataset.panel = 'settings';
  $('#cancel-restart').addEventListener('click', openSettings);
  $('#confirm-restart').addEventListener('click', restartGame);
}

function restartGame() {
  Object.assign(state, JSON.parse(JSON.stringify(initialState)));
  foods.forEach((food) => { food.units = 0; food.evolved = false; food.elapsed = 0; });
  foods[0].units = 1;
  pendingShareSales = [];
  shareElapsed = 0;
  foodEventWaitElapsed = 0;
  autosaveElapsed = 0;
  investmentSettlementRefresh = 0;
  for (const foodId of Object.keys(activeFoodEvents)) delete activeFoodEvents[foodId];
  pendingInvestmentTutorial = false;
  pendingEvolutionPurchase = null;
  activeTutorial = null;
  tutorialActionCallback = null;
  tutorialDismissible = false;
  pendingBlockchainDialogue = false;
  investmentRiskDialogueShown = false;
  investmentProductGuideStage = 'idle';
  focusedInvestmentProduct = null;
  tutorialLayer.hidden = true;
  try { localStorage.removeItem(saveKey); } catch {}
  renderAll();
  updatePurchaseMode();
  updatePurchaseButtons();
  dialog.close();
  saveGame();
}

function completeFoodPurchase(food, count, deferInvestmentTutorial = false) {
  const amount = foodPurchaseCost(food, count);
  if (!count || count > maxFoodUnits - food.units || amount > state.balance) return false;
  const wasEvolved = food.evolved;
  purchaseInProgress = true;
  state.balance -= amount;
  food.units += count;
  if (food.evolveAt && food.units >= food.evolveAt) food.evolved = true;
  if (wasEvolved !== food.evolved) food.elapsed = 0;
  renderAll();
  purchaseInProgress = false;
  if (!deferInvestmentTutorial) maybeShowInvestmentTutorial();
  return true;
}

function startRandomFoodEvent() {
  const eligibleFoods = foods.filter((food) => food.id !== 'golden-fish' && food.units > 0 && foodEventOptions[food.id] && !activeFoodEvents[food.id]);
  if (!eligibleFoods.length) return false;
  const food = eligibleFoods[Math.floor(Math.random() * eligibleFoods.length)];
  const options = foodEventOptions[food.id];
  const event = options[Math.floor(Math.random() * options.length)];
  activeFoodEvents[food.id] = { ...event, remaining: event.duration };
  renderAll();
  return true;
}

document.querySelectorAll('.menu-button').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.panel === 'carteira') return openWallet();
    if (button.dataset.panel === 'registro') {
      if (!state.investmentsUnlocked) return;
      if (activeTutorial === 'records-unlock') closeTutorial();
      openRecord();
      dialog.dataset.panel = 'records';
      if (!recordDialogueShown) {
        recordDialogueShown = true;
        showPorcoDialogue(recordHistoryText);
      }
      return;
    }
    if (button.dataset.panel === 'reset') { openReset(); dialog.dataset.panel = 'reset'; return; }
    if (button.dataset.panel === 'configuracoes') { openSettings(); dialog.dataset.panel = 'settings'; return; }
    if (button.dataset.panel === 'investimentos') {
      if (!state.investmentsUnlocked) return;
      if (activeTutorial === 'investment-unlock') closeTutorial();
      return openInvestments('pig', true);
    }
  });
});

$('#tutorial-action').addEventListener('click', () => {
  const callback = tutorialActionCallback;
  closeTutorial();
  if (callback) callback();
  else maybeShowInvestmentTutorial();
});

tutorialLayer.addEventListener('click', (event) => {
  if (!tutorialDismissible || tutorialCard.contains(event.target)) return;
  closeTutorial();
  maybeShowInvestmentTutorial();
});

$('#purchase-mode').addEventListener('click', () => {
  const modes = [1, 2, 5, 'max'];
  const currentIndex = modes.indexOf(state.purchaseMode);
  state.purchaseMode = modes[(currentIndex + 1) % modes.length];
  updatePurchaseMode();
  renderFoods();
  updateInvestmentButton();
});

foodGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-buy-food]');
  if (!button || button.disabled) return;
  const food = foods.find((item) => item.id === button.dataset.buyFood);
  if (!food) return;
  const count = selectedFoodQuantity(food);
  const amount = foodPurchaseCost(food, count);
  if (!count || amount > state.balance) return;
  if (activeTutorial === 'juice-evolution') return;
  if (food.id === 'lemon' && !state.firstLemonTutorialSeen) {
    state.firstLemonTutorialSeen = true;
    showTutorial('first-lemon', '.food-card[data-food="lemon"]', 'Expanda seu pomar', 'Você já tem 1 limoeiro inicial. Clique no botão destacado para comprar e plantar mais um; cada unidade produz limões para venda automaticamente.');
    return;
  }
  if (activeTutorial === 'first-lemon' && food.id === 'lemon') {
    closeTutorial();
    if (completeFoodPurchase(food, count, true)) {
      showTutorial('lemon-growth', null, 'Faça o pomar crescer', 'Quanto mais limoeiros você compra, mais limões pode vender e maior fica sua renda automática.', 'Entendi');
    }
    return;
  }
  const reachesJuice = food.id === 'lemon' && !food.evolved && food.units < 10 && food.units + count >= 10;
  if (reachesJuice && !state.juiceTutorialSeen) {
    state.juiceTutorialSeen = true;
    pendingEvolutionPurchase = { food, count };
    showTutorial(
      'juice-evolution',
      '.food-card[data-food="lemon"]',
      'Seu negócio vai evoluir!',
      'Com esta compra, você completa 10 limoeiros. Depois do investimento, o negócio otimiza a produção e começa a vender suco de limão para lucrar mais.',
      'Comprar e evoluir',
      () => {
        const pending = pendingEvolutionPurchase;
        pendingEvolutionPurchase = null;
        if (pending) completeFoodPurchase(pending.food, pending.count);
      }
    );
    return;
  }
  completeFoodPurchase(food, count);
});

$('.close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  const closedPanel = dialog.dataset.panel;
  updatePauseVisuals();
  const suppressBlockchainDialogue = suppressNextInvestmentCloseDialogue;
  suppressNextInvestmentCloseDialogue = false;
  if (closedPanel === 'investments' && pendingBlockchainDialogue && !suppressBlockchainDialogue) {
    pendingBlockchainDialogue = false;
    showPorcoDialogue(blockchainDialogueText);
  }
});
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

window.setInterval(() => {
  autosaveElapsed += gameTickMs;
  if (autosaveElapsed >= 1000) {
    autosaveElapsed = 0;
    saveGame();
  }
  investmentSettlementRefresh += gameTickMs;
  if (investmentSettlementRefresh >= 250) {
    investmentSettlementRefresh = 0;
    const now = Date.now();
    let settled = false;
    for (let i = pendingShareSales.length - 1; i >= 0; i -= 1) {
      if (pendingShareSales[i].dueAt > now) continue;
      state.balance += pendingShareSales[i].amount;
      addLog('Venda de cotas liquidada: R$ ' + moneyFormat.format(pendingShareSales[i].amount) + ' adicionados ao saldo.');
      pendingShareSales.splice(i, 1);
      settled = true;
    }
    if (dialog.open && dialog.dataset.panel === 'investments') {
      pendingShareSales.forEach((sale, index) => {
        const countdown = $('#sale-countdown-' + index);
        if (countdown) countdown.textContent = Math.max(0, Math.ceil((sale.dueAt - now) / 1000)) + ' s';
      });
    }
    if (settled) {
      updateHud(); updatePurchaseButtons();
      if (dialog.open && dialog.dataset.panel === 'investments') openInvestments('pig', false, dialog.dataset.investmentProduct || 'shares');
    }
  }
  if (dialog.open || porcoOverlay.open || !tutorialLayer.hidden) return;

  let investmentEffectExpired = false;
  for (const effect of ['baconBonusRemaining', 'baconDebuffRemaining', 'eggBonusRemaining', 'eggDebuffRemaining']) {
    if (state[effect] <= 0) continue;
    state[effect] = Math.max(0, state[effect] - gameTickMs);
    if (state[effect] === 0) investmentEffectExpired = true;
  }
  if (investmentEffectExpired) renderAll();

  let foodEventExpired = false;
  for (const [foodId, foodEvent] of Object.entries(activeFoodEvents)) {
    foodEvent.remaining -= gameTickMs;
    if (foodEvent.remaining <= 0) {
      delete activeFoodEvents[foodId];
      foodEventExpired = true;
    }
  }
  if (foodEventExpired) renderAll();
  foodEventWaitElapsed += gameTickMs;
  if (foodEventWaitElapsed >= 60000) {
    foodEventWaitElapsed = 0;
    startRandomFoodEvent();
  }

  let earned = false;
  for (const food of foods) {
    if (food.units < 1) continue;
    state.balance = Math.min(maxBalance, state.balance + foodIncome(food) * gameTickMs / 1000);
    earned = true;
    const speed = foodSpeedMultiplier(food);
    food.elapsed += gameTickMs * speed;
    const cycle = baseCycleDuration(food);
    food.elapsed %= cycle;
  }
  if (state.pigShares > 0 || state.duckShares > 0) {
    shareElapsed += gameTickMs;
    while (shareElapsed >= 1000) {
      if (state.pigShares > 0) state.investmentWalletBalance += state.pigShares * shareIncome * pacingScale * incomeMultiplier();
      if (state.duckShares > 0) state.investmentWalletBalance += state.duckShares * duckSharePromisedIncome * pataoYieldMultiplier() * pacingScale * incomeMultiplier();
      shareElapsed -= 1000;
      earned = true;
    }
  }
  if (state.pigTokens > 0) {
    state.balance += state.pigTokens * tokenIncome * pacingScale * incomeMultiplier() / (1000 / gameTickMs);
    earned = true;
  }
  if (state.duckTokens > 0) {
    state.balance += state.duckTokens * duckTokenPromisedIncome * pataoYieldMultiplier() * pacingScale * incomeMultiplier() / (1000 / gameTickMs);
    earned = true;
  }
  if (state.resetReserve > 0) {
    state.balance += resetIncome() / (1000 / gameTickMs);
    earned = true;
  }
  state.balance = Number.isFinite(state.balance) ? Math.max(0, Math.min(maxBalance, state.balance)) : maxBalance;
  uiRefreshElapsed += gameTickMs;
  if (earned && uiRefreshElapsed >= 100) {
    uiRefreshElapsed = 0;
    updateHud();
    updatePurchaseButtons();
    if (dialog.open && dialog.dataset.panel === 'wallet') {
      $('#wallet-pending').textContent = moneyFormat.format(state.investmentWalletBalance);
      $('#redeem-investment').disabled = state.investmentWalletBalance < 1;
    }
  }
}, gameTickMs);

loadGame();
window.addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveGame();
});
renderAll();
updatePurchaseMode();
window.setTimeout(() => {
  if (state.firstLemonTutorialSeen || state.tutorialsDisabled) return;
  state.firstLemonTutorialSeen = true;
  state.purchaseMode = 1;
  updatePurchaseMode();
  renderFoods();
  showTutorial('first-lemon', '.food-card[data-food="lemon"]', 'Expanda seu pomar', 'Você já tem 1 limoeiro inicial. Clique no botão destacado para comprar e plantar mais um; cada unidade produz limões para venda automaticamente.');
}, 2100);
