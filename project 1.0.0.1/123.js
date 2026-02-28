// ========== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ==========
function uuid() { return Date.now() + '-' + Math.random().toString(36).substr(2, 9); }

// ========== СОСТОЯНИЕ ==========
let grid = [];
let inventoryItems = [];
let equipmentItems = {};
let savedItems = [];
let savedMutants = [];
let savedAnomalies = [];
let savedNPCs = [];

let character = {
    name: 'Сталкер', group: 'Одиночка', money: 13654,
    img: 'https://i.imgur.com/4LGAZ8t.png',
    health: 100, stamina: 100, satiety: 100, radiation: 0, bleeding: 0, psiHealth: 100
};

let gameState = {
    location: 'cordon',
    locationEnemy: null,
    locationAnomaly: null,
    locationNPC: null,
    locationItems: [],
    log: []
};

let mutantInfoOpen = false;
let currentAnomaly = null;
let currentNPC = null;
let npcCurrentPhraseIndex = 0;

// Новые глобальные переменные
let savedFactions = [];
let companions = [];
let playerReputation = 0;
let playerRank = 0;
let playerFaction = null;

// ========== СИСТЕМА ВРЕМЕНИ ==========
let gameHour = 8;
let gameDay = 1;
const hourNames = ['ночи', 'ночи', 'ночи', 'ночи', 'ночи', 'утра', 'утра', 'утра', 'утра', 'утра', 'дня', 'дня', 'дня', 'дня', 'дня', 'дня', 'вечера', 'вечера', 'вечера', 'вечера', 'вечера', 'ночи', 'ночи', 'ночи'];

function advanceTime(hours = 1) {
    gameHour += hours;
    if (gameHour >= 24) {
        gameDay += Math.floor(gameHour / 24);
        gameHour %= 24;
    }
    applyEffects();
    updateTimeDisplay();
}

function getTimeString() {
    return `${gameDay}-й день, ${gameHour}:00 ${hourNames[gameHour]}`;
}

function updateTimeDisplay() {
    document.getElementById('gameTimeDisplay').innerText = getTimeString();
}

// ========== ПОЛНАЯ КАРТА ЛОКАЦИЙ (сокращена для примера, добавьте остальные из исходного кода) ==========
const locations = {
    cordon: { 
        name: 'Кордон', 
        desc: 'Вход в Зону...', 
        descriptions: [], 
        exits: { north: { target: 'dump', label: 'на север (Свалка)' } }, 
        possibleItems: [], 
        possibleMutants: [], 
        possibleAnomalies: [], 
        possibleNPCs: [], 
        enemyChance: 30, 
        anomalyChance: 30, 
        background: '' 
    },
    dump: { 
        name: 'Свалка', 
        desc: 'Гигантская свалка...', 
        descriptions: [], 
        exits: { south: { target: 'cordon', label: 'на юг (Кордон)' } }, 
        possibleItems: [], 
        possibleMutants: [], 
        possibleAnomalies: [], 
        possibleNPCs: [], 
        enemyChance: 30, 
        anomalyChance: 30, 
        background: '' 
    }
    // ... остальные локации (скопируйте из полной версии)
};

// ========== ИНИЦИАЛИЗАЦИЯ СЕТКИ ИНВЕНТАРЯ ==========
const inventoryEl = document.getElementById('inventory');
for (let y = 0; y < 10; y++) {
    grid[y] = [];
    for (let x = 0; x < 10; x++) {
        grid[y][x] = null;
        const cell = document.createElement('div');
        cell.className = 'cell';
        inventoryEl.appendChild(cell);
    }
}

// ========== КЛАСС ITEM ==========
class Item {
    constructor(data) {
        this.id = data.id || uuid();
        this.templateId = data.templateId || null;
        this.name = data.name || 'Без названия';
        this.category = data.category || 'предмет';
        this.w = data.w || 1;
        this.h = data.h || 1;
        this.x = data.x !== undefined ? data.x : 0;
        this.y = data.y !== undefined ? data.y : 0;
        this.price = data.price || 0;
        this.condition = data.condition || 100;
        this.weight = data.weight || 1.0;
        this.desc = data.desc || '';
        this.img = data.img || '';
        this.rotated = data.rotated || false;
        this.stack = data.stack || 1;
        if (data.category === 'оружие') {
            this.maxDurability = data.maxDurability || 100;
            this.durability = data.durability !== undefined ? data.durability : this.maxDurability;
        }
        if (data.category === 'броня' || data.category === 'шлем') {
            this.maxDurability = data.maxDurability || 100;
            this.durability = data.durability !== undefined ? data.durability : this.maxDurability;
        }
        Object.assign(this, data);
    }
    get width() { return this.rotated ? this.h : this.w; }
    get height() { return this.rotated ? this.w : this.h; }
    canPlace(x, y) {
        if (x < 0 || y < 0 || x + this.width > 10 || y + this.height > 10) return false;
        for (let dy = 0; dy < this.height; dy++) {
            for (let dx = 0; dx < this.width; dx++) {
                if (grid[y + dy][x + dx] && grid[y + dy][x + dx] !== this) return false;
            }
        }
        return true;
    }
    place(x, y) {
        this.clearGrid();
        if (!this.canPlace(x, y)) return false;
        this.x = x; this.y = y;
        for (let dy = 0; dy < this.height; dy++) {
            for (let dx = 0; dx < this.width; dx++) {
                grid[y + dy][x + dx] = this;
            }
        }
        return true;
    }
    clearGrid() {
        for (let y = 0; y < 10; y++) {
            for (let x = 0; x < 10; x++) {
                if (grid[y][x] === this) grid[y][x] = null;
            }
        }
    }
    rotate() {
        this.rotated = !this.rotated;
        if (!this.canPlace(this.x, this.y)) {
            this.rotated = !this.rotated;
            return false;
        }
        this.updateGrid();
        return true;
    }
    updateGrid() {
        this.clearGrid();
        for (let dy = 0; dy < this.height; dy++) {
            for (let dx = 0; dx < this.width; dx++) {
                grid[this.y + dy][this.x + dx] = this;
            }
        }
    }
    use() {
        if (this.category === 'еда' || this.category === 'медикаменты') {
            character.health += this.healthRestore || 0;
            character.satiety += this.satietyRestore || 0;
            character.radiation += this.radiationChange || 0;
            character.bleeding -= this.bleedingStop || 0;
            if (character.health > 100) character.health = 100;
            if (character.health < 0) character.health = 0;
            if (character.satiety > 100) character.satiety = 100;
            if (character.satiety < 0) character.satiety = 0;
            if (character.radiation > 100) character.radiation = 100;
            if (character.radiation < 0) character.radiation = 0;
            if (character.bleeding < 0) character.bleeding = 0;
            this.stack--;
            if (this.stack <= 0) return 'delete';
            return 'update';
        }
        return null;
    }
    decreaseDurability(amount = 1) {
        if (this.category === 'оружие' || this.category === 'броня' || this.category === 'шлем') {
            this.durability = Math.max(0, this.durability - amount);
            return this.durability <= 0;
        }
        return false;
    }
}

// ========== ФУНКЦИИ ВЕСА И ХАРАКТЕРИСТИК ==========
function calculateTotalWeight() {
    let total = 0;
    inventoryItems.forEach(i => total += (i.weight || 0) * (i.stack || 1));
    Object.values(equipmentItems).forEach(i => total += (i.weight || 0) * (i.stack || 1));
    return total;
}

function updateWeight() {
    const total = calculateTotalWeight();
    const percent = Math.min(100, (total / 25) * 100);
    document.getElementById('weight-fill').style.width = percent + '%';
    document.getElementById('weight-text').innerText = total.toFixed(2) + ' / 25.0 кг';
}

function calculateStats() {
    let health = character.health, stamina = character.stamina, satiety = character.satiety,
        radiation = character.radiation, bleeding = character.bleeding, psiHealth = character.psiHealth;
    let armorCondition = equipmentItems.armorSlot ? equipmentItems.armorSlot.durability : 0;
    let burn = 0, shock = 0, chem = 0, radProt = 0, psy = 0, strike = 0, bullet = 0;
    for (let slot in equipmentItems) {
        let it = equipmentItems[slot];
        burn += it.burnProt || 0;
        shock += it.shockProt || 0;
        chem += it.chemProt || 0;
        radProt += it.radProt || 0;
        psy += it.psyProt || 0;
        strike += it.strikeProt || 0;
        bullet += it.bulletProt || 0;
        health += it.healthBonus || 0;
        stamina += it.staminaBonus || 0;
        radiation -= it.radiationResist || 0;
    }
    if (health > 100) health = 100; if (health < 0) health = 0;
    if (stamina > 100) stamina = 100; if (stamina < 0) stamina = 0;
    if (satiety > 100) satiety = 100; if (satiety < 0) satiety = 0;
    if (radiation > 100) radiation = 100; if (radiation < 0) radiation = 0;
    if (bleeding > 100) bleeding = 100; if (bleeding < 0) bleeding = 0;
    if (psiHealth > 100) psiHealth = 100; if (psiHealth < 0) psiHealth = 0;
    document.getElementById('healthFill').style.width = health + '%';
    document.getElementById('healthValue').innerText = Math.round(health) + '%';
    document.getElementById('staminaFill').style.width = stamina + '%';
    document.getElementById('staminaValue').innerText = Math.round(stamina) + '%';
    document.getElementById('satietyFill').style.width = satiety + '%';
    document.getElementById('satietyValue').innerText = Math.round(satiety) + '%';
    document.getElementById('radFill').style.width = radiation + '%';
    document.getElementById('radValue').innerText = Math.round(radiation) + '%';
    document.getElementById('bleedingFill').style.width = bleeding + '%';
    document.getElementById('bleedingValue').innerText = Math.round(bleeding) + '%';
    document.getElementById('psiHealthFill').style.width = psiHealth + '%';
    document.getElementById('psiHealthValue').innerText = Math.round(psiHealth) + '%';
    document.getElementById('armorCondFill').style.width = armorCondition + '%';
    document.getElementById('armorCondValue').innerText = Math.round(armorCondition) + '%';
    document.getElementById('statBurn').innerText = burn;
    document.getElementById('statShock').innerText = shock;
    document.getElementById('statChem').innerText = chem;
    document.getElementById('statRad').innerText = radProt;
    document.getElementById('statPsy').innerText = psy;
    document.getElementById('statBullet').innerText = bullet;
    document.getElementById('statStrike').innerText = strike;
}

// ========== ФУНКЦИИ СОХРАНЕНИЯ ==========
function saveToLocal() {
    const data = {
        inventory: inventoryItems.map(i => ({ ...i })),
        equipment: equipmentItems,
        saved: savedItems,
        savedMutants: savedMutants,
        savedAnomalies: savedAnomalies,
        savedNPCs: savedNPCs,
        savedFactions: savedFactions,
        companions: companions,
        playerReputation: playerReputation,
        playerRank: playerRank,
        playerFaction: playerFaction,
        character: character,
        gameState: gameState,
        gameDay: gameDay,
        gameHour: gameHour,
        locations: {}
    };
    for (let key in locations) {
        data.locations[key] = {
            name: locations[key].name,
            desc: locations[key].desc,
            descriptions: locations[key].descriptions,
            exits: locations[key].exits,
            possibleItems: locations[key].possibleItems,
            possibleMutants: locations[key].possibleMutants,
            possibleAnomalies: locations[key].possibleAnomalies,
            possibleNPCs: locations[key].possibleNPCs,
            enemyChance: locations[key].enemyChance,
            anomalyChance: locations[key].anomalyChance,
            background: locations[key].background
        };
    }
    localStorage.setItem('stalkerInventory', JSON.stringify(data));
}

function loadFromLocal() {
    const data = JSON.parse(localStorage.getItem('stalkerInventory') || '{}');
    if (data.inventory) inventoryItems = data.inventory.map(d => new Item(d));
    if (data.equipment) {
        equipmentItems = {};
        for (let slot in data.equipment) equipmentItems[slot] = new Item(data.equipment[slot]);
    }
    if (data.saved) savedItems = data.saved;
    if (!savedItems || savedItems.length === 0) createDefaultItems();
    if (data.savedMutants) savedMutants = data.savedMutants;
    if (!savedMutants || savedMutants.length === 0) createDefaultMutants();
    if (data.savedAnomalies) savedAnomalies = data.savedAnomalies;
    if (!savedAnomalies || savedAnomalies.length === 0) createDefaultAnomalies();
    if (data.savedNPCs) savedNPCs = data.savedNPCs;
    if (!savedNPCs || savedNPCs.length === 0) createDefaultNPCs();
    if (data.savedFactions) savedFactions = data.savedFactions;
    if (!savedFactions || savedFactions.length === 0) createDefaultFactions();
    if (data.companions) companions = data.companions;
    if (data.playerReputation !== undefined) playerReputation = data.playerReputation;
    if (data.playerRank !== undefined) playerRank = data.playerRank;
    if (data.playerFaction !== undefined) playerFaction = data.playerFaction;
    if (data.character) character = { ...character, ...data.character };
    if (data.gameState) gameState = data.gameState;
    if (data.gameDay !== undefined) gameDay = data.gameDay;
    if (data.gameHour !== undefined) gameHour = data.gameHour;
    if (data.locations) {
        for (let key in data.locations) {
            if (locations[key]) {
                locations[key].name = data.locations[key].name || locations[key].name;
                locations[key].desc = data.locations[key].desc || locations[key].desc;
                locations[key].descriptions = data.locations[key].descriptions || [];
                locations[key].exits = data.locations[key].exits || locations[key].exits;
                locations[key].possibleItems = data.locations[key].possibleItems || [];
                locations[key].possibleMutants = data.locations[key].possibleMutants || [];
                locations[key].possibleAnomalies = data.locations[key].possibleAnomalies || [];
                locations[key].possibleNPCs = data.locations[key].possibleNPCs || [];
                locations[key].enemyChance = data.locations[key].enemyChance || 30;
                locations[key].anomalyChance = data.locations[key].anomalyChance || 30;
                locations[key].background = data.locations[key].background || '';
            }
        }
    }
    updateCharacterDisplay();
}

// ========== ПРЕДУСТАНОВЛЕННЫЕ ГРУППИРОВКИ ==========
function createDefaultFactions() {
    const factionNames = [
        'Одиночки', 'Монолит', 'Военные', 'Наёмники', 'Учёные',
        'Долг', 'Свобода', 'Бандиты', 'Зомбированные', 'Неизвестные',
        'Торговцы', 'Наёмники Арены'
    ];
    // Таблица отношений (числа)
    const rels = [
        [0, -5000, -5000, -5000, 0, 0, 0, -5000, -5000, 0, 0, -5000],
        [-5000, 5000, -5000, -5000, -5000, -5000, -5000, 5000, 5000, -5000, 0, -5000],
        [-5000, -5000, 5000, -5000, 0, -5000, -5000, -5000, -5000, 0, 0, -5000],
        [-5000, -5000, -5000, 5000, -5000, -5000, -5000, 0, -5000, -5000, 0, -5000],
        [0, -5000, 1000, -5000, 5000, 5000, -5000, -500, -5000, 0, 0, 0],
        [0, -5000, -500, -5000, 5000, 5000, -5000, -5000, -5000, 0, 0, 0],
        [0, -5000, -5000, -5000, -1500, -5000, 5000, 0, -5000, 0, 0, 0],
        [-5000, -5000, -500, 0, -5000, -5000, 0, 0, -5000, -5000, 0, -5000],
        [-5000, 5000, -5000, -5000, -5000, -5000, -5000, -5000, 5000, -5000, 0, -5000],
        [0, -5000, -5000, -5000, 0, 0, 0, -500, -5000, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        [-5000, -5000, -5000, 0, 0, 0, -5000, -5000, 0, 0, 0, 0]
    ];

    savedFactions = factionNames.map((name, i) => {
        const relations = {};
        factionNames.forEach((_, j) => {
            if (i !== j) {
                relations[factionNames[j]] = rels[i][j];
            }
        });
        return {
            id: uuid(),
            name: name,
            relations: relations,
            locations: [],
            playerRank: 0
        };
    });
    saveToLocal();
}

// ========== ПРЕДУСТАНОВЛЕННЫЕ ПРЕДМЕТЫ ==========
function createDefaultItems() {
    savedItems = [
        // Пистолеты
        { id: uuid(), name: 'ПМм', category: 'оружие', w:2, h:1, price:280, weight:0.73, desc:'Пистолет Макарова модернизированный.', accuracy:0.4, recoil:0.4, handling:100, ammo:'9×18 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'ПБ-1с', category: 'оружие', w:2, h:1, price:300, weight:0.97, desc:'Пистолет бесшумный.', accuracy:0.35, recoil:0.3, handling:100, ammo:'9×18 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'Фора-12Мк2', category: 'оружие', w:2, h:1, price:350, weight:0.83, desc:'Украинский пистолет.', accuracy:0.37, recoil:0.35, handling:100, ammo:'9×18 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'ХПСС-1м', category: 'оружие', w:2, h:1, price:500, weight:0.88, desc:'Самозарядный пистолет 9×19 мм.', accuracy:0.27, recoil:0.6, handling:100, ammo:'9×19 мм', maxDurability:2325, durability:2325 },
        { id: uuid(), name: 'Марта', category: 'оружие', w:2, h:1, price:900, weight:1.0, desc:'Пистолет 9×19 мм.', accuracy:0.26, recoil:0.65, handling:100, ammo:'9×19 мм', maxDurability:769, durability:769 },
        { id: uuid(), name: 'Волкер-П9м', category: 'оружие', w:2, h:1, price:800, weight:0.69, desc:'Пистолет 9×19 мм.', accuracy:0.3, recoil:0.47, handling:100, ammo:'9×19 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'Кора-919', category: 'оружие', w:2, h:1, price:1100, weight:1.1, desc:'Пистолет .45 ACP.', accuracy:0.22, recoil:1.5, handling:100, ammo:'.45 ACP', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'СИП-т М200', category: 'оружие', w:2, h:1, price:1200, weight:0.72, desc:'Чешский пистолет.', accuracy:0.24, recoil:0.6, handling:100, ammo:'9×19 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'УДП «Компакт»', category: 'оружие', w:2, h:1, price:1500, weight:0.7, desc:'Универсальный пистолет.', accuracy:0.28, recoil:0.6, handling:100, ammo:'9×19 мм', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'Чёрный ястреб', category: 'оружие', w:2, h:1, price:2500, weight:1.7, desc:'Пистолет .45 ACP.', accuracy:0.2, recoil:6.0, handling:87, ammo:'.45 ACP', maxDurability:3333, durability:3333 },
        // Дробовики
        { id: uuid(), name: 'Обрез', category: 'оружие', w:2, h:1, price:400, weight:1.9, desc:'Укороченное ружьё.', accuracy:0.5, recoil:4.0, handling:90, ammo:'12×70', maxDurability:1000, durability:1000 },
        { id: uuid(), name: 'Охотничье ружьё', category: 'оружие', w:2, h:2, price:500, weight:3.1, desc:'ТОЗ-34.', accuracy:0.4, recoil:3.0, handling:87, ammo:'12×70', maxDurability:588, durability:588 },
        { id: uuid(), name: 'Чейзер-13', category: 'оружие', w:2, h:2, price:2150, weight:3.0, desc:'Самозарядный дробовик.', accuracy:0.5, recoil:3.0, handling:100, ammo:'12×70', maxDurability:2000, durability:2000 },
        { id: uuid(), name: 'СПСА-14', category: 'оружие', w:2, h:2, price:2000, weight:4.4, desc:'Боевой карабин.', accuracy:0.5, recoil:5.0, handling:88, ammo:'12×70', maxDurability:3333, durability:3333 },
        { id: uuid(), name: 'Отбойник', category: 'оружие', w:2, h:2, price:9000, weight:3.0, desc:'Экспериментальный дробовик.', accuracy:0.25, recoil:3.0, handling:88, ammo:'12×70', maxDurability:285, durability:285 },
        // Пистолеты-пулемёты
        { id: uuid(), name: 'Гадюка-5', category: 'оружие', w:2, h:1, price:1100, weight:2.5, desc:'ПП 9×19 мм.', accuracy:0.25, recoil:0.2, handling:89.3, ammo:'9×19 мм', maxDurability:5000, durability:5000 },
        // Штурмовые винтовки
        { id: uuid(), name: 'АКМ-74/2У', category: 'оружие', w:2, h:2, price:1000, weight:2.7, desc:'Укороченный АК.', accuracy:0.35, recoil:0.3, handling:89.1, ammo:'5.45×39 мм', maxDurability:10000, durability:10000 },
        { id: uuid(), name: 'АКМ-74/2', category: 'оружие', w:2, h:2, price:2000, weight:3.3, desc:'Автомат Калашникова.', accuracy:0.2, recoil:0.15, handling:87.5, ammo:'5.45×39 мм', maxDurability:10000, durability:10000 },
        { id: uuid(), name: 'АС-96/2 (Обокан)', category: 'оружие', w:2, h:2, price:2500, weight:3.9, desc:'Экспериментальный автомат.', accuracy:0.17, recoil:0.125, handling:87, ammo:'5.45×39 мм', maxDurability:10000, durability:10000 },
        { id: uuid(), name: 'Гром-С14', category: 'оружие', w:2, h:2, price:10000, weight:3.2, desc:'Спецавтомат с гранатомётом.', accuracy:0.18, recoil:0.3, handling:89.5, ammo:'9×39 мм', maxDurability:10000, durability:10000 },
        { id: uuid(), name: 'СА «ЛАВИНА»', category: 'оружие', w:2, h:2, price:9000, weight:2.5, desc:'Спецавтомат 9×39 мм.', accuracy:0.14, recoil:0.3, handling:89.6, ammo:'9×39 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'ИЛ86', category: 'оружие', w:2, h:2, price:4000, weight:5.0, desc:'Автомат 5.56×45 мм.', accuracy:0.25, recoil:0.15, handling:86.5, ammo:'5.56×45 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'ТРс-301', category: 'оружие', w:2, h:2, price:5000, weight:2.7, desc:'Чешская винтовка.', accuracy:0.18, recoil:0.15, handling:88, ammo:'5.56×45 мм', maxDurability:10000, durability:10000 },
        { id: uuid(), name: 'СГИ-5к', category: 'оружие', w:2, h:2, price:6500, weight:4.0, desc:'СВД в роли штурмовой.', accuracy:0.13, recoil:0.25, handling:86, ammo:'7.62×54 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'ГП37', category: 'оружие', w:2, h:2, price:7500, weight:3.6, desc:'Немецкая винтовка.', accuracy:0.14, recoil:0.2, handling:88.5, ammo:'7.62×51 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'ФТ-200М', category: 'оружие', w:2, h:2, price:17000, weight:4.6, desc:'Французская винтовка.', accuracy:0.2, recoil:0.2, handling:88, ammo:'5.56×45 мм', maxDurability:5000, durability:5000 },
        // Пулемёты
        { id: uuid(), name: 'РП-74', category: 'оружие', w:2, h:3, price:50000, weight:7.5, desc:'Ручной пулемёт 7.62×54 мм.', accuracy:0.85, recoil:1.0, handling:70, ammo:'7.62×54 мм', maxDurability:10000, durability:10000 },
        // Снайперские винтовки
        { id: uuid(), name: 'Винтарь-ВС', category: 'оружие', w:2, h:2, price:12000, weight:3.2, desc:'Винтовка 9×39 мм, глушитель.', accuracy:0.05, recoil:0.125, handling:89.6, ammo:'9×39 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'СВУмк-2', category: 'оружие', w:2, h:2, price:10000, weight:4.4, desc:'СВУ булл-пап.', accuracy:0.05, recoil:2.5, handling:84, ammo:'7.62×54 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'СВДм-2', category: 'оружие', w:2, h:2, price:15000, weight:4.9, desc:'СВД модернизированная.', accuracy:0.03, recoil:2.0, handling:78, ammo:'7.62×54 мм', maxDurability:5000, durability:5000 },
        { id: uuid(), name: 'Гаусс-пушка', category: 'оружие', w:2, h:3, price:25000, weight:5.5, desc:'Электромагнитное оружие.', accuracy:0.01, recoil:0.05, handling:86, ammo:'аккумуляторы', maxDurability:100000, durability:100000 },
        // Гранатомёты
        { id: uuid(), name: 'Бульдог-6', category: 'оружие', w:2, h:2, price:12000, weight:6.2, desc:'6-зарядный гранатомёт.', accuracy:0.5, recoil:4.0, handling:100, ammo:'ВОГ-25', maxDurability:33333, durability:33333 },
        { id: uuid(), name: 'РПГ-7у', category: 'оружие', w:2, h:3, price:10000, weight:6.3, desc:'Реактивный гранатомёт.', accuracy:1.5, recoil:6.0, handling:100, ammo:'ОГ-7В', maxDurability:33333, durability:33333 },
        // Патроны
        { id: uuid(), name: '9×18 мм', category: 'патроны', w:1, h:1, price:10, weight:0.01, desc:'Патроны 9×18 мм.', stack:50 },
        { id: uuid(), name: '9×19 мм', category: 'патроны', w:1, h:1, price:15, weight:0.01, desc:'Патроны 9×19 мм.', stack:50 },
        { id: uuid(), name: '.45 ACP', category: 'патроны', w:1, h:1, price:20, weight:0.015, desc:'Патроны .45 ACP.', stack:30 },
        { id: uuid(), name: '12×70', category: 'патроны', w:1, h:1, price:8, weight:0.02, desc:'Дробовые патроны.', stack:20 },
        { id: uuid(), name: '5.45×39 мм', category: 'патроны', w:1, h:1, price:12, weight:0.012, desc:'Патроны 5.45×39 мм.', stack:30 },
        { id: uuid(), name: '5.56×45 мм', category: 'патроны', w:1, h:1, price:15, weight:0.012, desc:'Патроны 5.56×45 мм.', stack:30 },
        { id: uuid(), name: '7.62×39 мм', category: 'патроны', w:1, h:1, price:14, weight:0.016, desc:'Патроны 7.62×39 мм.', stack:30 },
        { id: uuid(), name: '7.62×54 мм', category: 'патроны', w:1, h:1, price:18, weight:0.022, desc:'Винтовочные патроны.', stack:20 },
        { id: uuid(), name: '9×39 мм', category: 'патроны', w:1, h:1, price:25, weight:0.024, desc:'Дозвуковые патроны.', stack:20 },
        // Шлемы
        { id: uuid(), name: 'Противогаз', category: 'шлем', w:2, h:2, price:1000, weight:4, desc:'Общевойсковой противогаз.', burnProt:0, shockProt:0, chemProt:9, radProt:2, psyProt:7, strikeProt:0, bulletProt:0, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Стальной шлем', category: 'шлем', w:2, h:2, price:1200, weight:4, desc:'Армейский шлем.', burnProt:0, shockProt:0, chemProt:0, radProt:0, psyProt:14, strikeProt:10, bulletProt:10, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Шлем «Заслон»', category: 'шлем', w:2, h:2, price:6000, weight:4, desc:'Усиленный шлем.', burnProt:0, shockProt:0, chemProt:9, radProt:3, psyProt:21, strikeProt:0, bulletProt:6, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Шлем «Сфера М12»', category: 'шлем', w:2, h:2, price:6000, weight:4, desc:'Шлем с ПНВ.', burnProt:0, shockProt:0, chemProt:4, radProt:2, psyProt:17, strikeProt:0, bulletProt:22, artefactSlots:0, nightVision:'2gen' },
        { id: uuid(), name: 'Тактический шлем', category: 'шлем', w:2, h:2, price:7000, weight:4, desc:'Облегчённый шлем.', burnProt:0, shockProt:0, chemProt:3, radProt:2, psyProt:14, strikeProt:0, bulletProt:21, artefactSlots:0, nightVision:'1gen' },
        // Броня
        { id: uuid(), name: 'Кожаный плащ', category: 'броня', w:2, h:2, price:500, weight:4, desc:'Обычная куртка.', burnProt:4, shockProt:0, chemProt:2, radProt:0, psyProt:0, strikeProt:7, bulletProt:2, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Комбинезон «Заря»', category: 'броня', w:2, h:2, price:5000, weight:5, desc:'Научный комбинезон.', burnProt:11, shockProt:9, chemProt:6, radProt:4, psyProt:0, strikeProt:11, bulletProt:3, artefactSlots:2, nightVision:'none' },
        { id: uuid(), name: 'ПС5-М «Универсальная защита»', category: 'броня', w:2, h:2, price:6500, weight:7, desc:'Боевой комбинезон.', burnProt:9, shockProt:9, chemProt:5, radProt:3, psyProt:0, strikeProt:17, bulletProt:4, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Комбинезон «Ветер свободы»', category: 'броня', w:2, h:2, price:6500, weight:4, desc:'Комбинезон «Свободы».', burnProt:12, shockProt:11, chemProt:7, radProt:4, psyProt:0, strikeProt:15, bulletProt:3, artefactSlots:2, nightVision:'none' },
        { id: uuid(), name: 'Комбинезон «СЕВА»', category: 'броня', w:2, h:2, price:25000, weight:10, desc:'Замкнутая система.', burnProt:15, shockProt:17, chemProt:19, radProt:9, psyProt:20, strikeProt:15, bulletProt:4, artefactSlots:2, nightVision:'none' },
        { id: uuid(), name: 'Бронекостюм «Берилл-5М»', category: 'броня', w:2, h:2, price:12500, weight:9, desc:'Общевойсковой.', burnProt:9, shockProt:5, chemProt:5, radProt:2, psyProt:0, strikeProt:21, bulletProt:7, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Бронежилет ЧН-3а', category: 'броня', w:2, h:2, price:20000, weight:11, desc:'Бронежилет «Долга».', burnProt:14, shockProt:13, chemProt:7, radProt:6, psyProt:0, strikeProt:22, bulletProt:7, artefactSlots:1, nightVision:'none' },
        { id: uuid(), name: 'Комбинезон «Страж свободы»', category: 'броня', w:2, h:2, price:18500, weight:8, desc:'Усиленный «Свободы».', burnProt:14, shockProt:15, chemProt:11, radProt:7, psyProt:0, strikeProt:20, bulletProt:7, artefactSlots:1, nightVision:'none' },
        { id: uuid(), name: 'ПСЗ-9д «Броня Долга»', category: 'броня', w:2, h:2, price:25000, weight:15, desc:'Тяжёлый «Долга».', burnProt:9, shockProt:9, chemProt:6, radProt:3, psyProt:0, strikeProt:26, bulletProt:14, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Бронекостюм «Булат»', category: 'броня', w:2, h:2, price:25000, weight:12, desc:'Элитный бронекостюм.', burnProt:13, shockProt:9, chemProt:6, radProt:5, psyProt:0, strikeProt:24, bulletProt:14, artefactSlots:0, nightVision:'none' },
        { id: uuid(), name: 'Экзоскелет', category: 'броня', w:2, h:3, price:60000, weight:25, desc:'Экзоскелет с сервоприводами.', burnProt:13, shockProt:13, chemProt:13, radProt:5, psyProt:17, strikeProt:27, bulletProt:15, artefactSlots:1, nightVision:'1gen' },
        // Артефакты (ТЧ)
        { id: uuid(), name: 'Бенгальский огонь', category: 'артефакт', w:1, h:1, price:1000, weight:0.2, desc:'Повышает выносливость.', staminaBonus:36, shockProt:-10 },
        { id: uuid(), name: 'Вспышка', category: 'артефакт', w:1, h:1, price:2500, weight:0.2, desc:'Сильно повышает выносливость.', staminaBonus:73, shockProt:-10 },
        { id: uuid(), name: 'Лунный свет', category: 'артефакт', w:1, h:1, price:5000, weight:0.2, desc:'Макс. выносливость.', staminaBonus:109, shockProt:-10 },
        { id: uuid(), name: 'Кровь камня', category: 'артефакт', w:1, h:1, price:1000, weight:0.3, desc:'Ускоряет регенерацию.', healthBonus:200, strikeProt:-10, woundProt:-10, bulletProt:-10 },
        { id: uuid(), name: 'Ломоть мяса', category: 'артефакт', w:1, h:1, price:2500, weight:0.3, desc:'Сильно ускоряет регенерацию.', healthBonus:400, strikeProt:-10, woundProt:-10, bulletProt:-10 },
        { id: uuid(), name: 'Душа', category: 'артефакт', w:1, h:1, price:5000, weight:0.3, desc:'Макс. регенерация.', healthBonus:600, strikeProt:-10, woundProt:-10, bulletProt:-10 },
        { id: uuid(), name: 'Слизь', category: 'артефакт', w:1, h:1, price:1000, weight:0.1, desc:'Увеличивает кровотечение, защита от ожогов.', bleedingStop:-133, burnProt:10, chemProt:10 },
        { id: uuid(), name: 'Слизняк', category: 'артефакт', w:1, h:1, price:2500, weight:0.1, desc:'Увеличивает кровотечение.', bleedingStop:-267, burnProt:10, chemProt:10 },
        { id: uuid(), name: 'Слюда', category: 'артефакт', w:1, h:1, price:5000, weight:0.1, desc:'Сильное кровотечение.', bleedingStop:-400, burnProt:10, chemProt:10 },
        { id: uuid(), name: 'Медуза', category: 'артефакт', w:1, h:1, price:1000, weight:0.2, desc:'Слегка усиливает пулестойкость.', bulletProt:2, radiationResist:-5 },
        { id: uuid(), name: 'Каменный цветок', category: 'артефакт', w:1, h:1, price:2500, weight:0.2, desc:'Усиливает пулестойкость.', bulletProt:3, radiationResist:-5 },
        { id: uuid(), name: 'Ночная звезда', category: 'артефакт', w:1, h:1, price:5000, weight:0.2, desc:'Сильная пулестойкость.', bulletProt:5, radiationResist:-5 },
        { id: uuid(), name: 'Выверт', category: 'артефакт', w:1, h:1, price:1000, weight:0.2, desc:'Защита от разрыва.', woundProt:2, radiationResist:-5 },
        { id: uuid(), name: 'Грави', category: 'артефакт', w:1, h:1, price:2500, weight:0.2, desc:'Защита от разрыва.', woundProt:3, radiationResist:-5 },
        { id: uuid(), name: 'Золотая рыбка', category: 'артефакт', w:1, h:1, price:5000, weight:0.2, desc:'Сильная защита от разрыва.', woundProt:5, radiationResist:-5 },
        { id: uuid(), name: 'Колючка', category: 'артефакт', w:1, h:1, price:1000, weight:0.1, desc:'Снижает радиацию.', radiationResist:10, bleedingStop:-100 },
        { id: uuid(), name: 'Кристальная колючка', category: 'артефакт', w:1, h:1, price:2500, weight:0.1, desc:'Снижает радиацию.', radiationResist:20, bleedingStop:-100 },
        { id: uuid(), name: 'Морской ёж', category: 'артефакт', w:1, h:1, price:5000, weight:0.1, desc:'Сильно снижает радиацию.', radiationResist:30, bleedingStop:-100 },
        { id: uuid(), name: 'Капли', category: 'артефакт', w:1, h:1, price:1000, weight:0.1, desc:'Снижают радиацию.', radiationResist:10, staminaBonus:-18 },
        { id: uuid(), name: 'Огненный шар', category: 'артефакт', w:1, h:1, price:2500, weight:0.1, desc:'Снижают радиацию.', radiationResist:20, staminaBonus:-18 },
        { id: uuid(), name: 'Кристалл', category: 'артефакт', w:1, h:1, price:5000, weight:0.1, desc:'Макс. снижение радиации.', radiationResist:30, staminaBonus:-18 },
        { id: uuid(), name: 'Пустышка', category: 'артефакт', w:1, h:1, price:5000, weight:0.2, desc:'Защита от ожогов.', burnProt:30 },
        { id: uuid(), name: 'Плёнка', category: 'артефакт', w:1, h:1, price:5000, weight:0.1, desc:'Химзащита.', chemProt:30 },
        { id: uuid(), name: 'Пружина', category: 'артефакт', w:1, h:1, price:5000, weight:0.2, desc:'Гашение ударов.', strikeProt:30 },
        { id: uuid(), name: 'Батарейка', category: 'артефакт', w:1, h:1, price:6000, weight:0.2, desc:'Электрозащита.', shockProt:30, radiationResist:1 },
        // Медикаменты
        { id: uuid(), name: 'Бинт', category: 'медикаменты', w:1, h:1, price:80, weight:0.05, desc:'Останавливает кровотечение.', healthRestore:10, bleedingStop:50 },
        { id: uuid(), name: 'Аптечка', category: 'медикаменты', w:1, h:1, price:250, weight:0.1, desc:'Восстанавливает здоровье.', healthRestore:60, bleedingStop:30, radiationChange:-10 },
        { id: uuid(), name: 'Армейская аптечка', category: 'медикаменты', w:1, h:1, price:650, weight:0.1, desc:'Улучшенная аптечка.', healthRestore:100, bleedingStop:100, radiationChange:-10 },
        { id: uuid(), name: 'Научная аптечка', category: 'медикаменты', w:1, h:1, price:800, weight:0.1, desc:'Мощная аптечка.', healthRestore:100, bleedingStop:30, radiationChange:-100 },
        { id: uuid(), name: 'Противорадиационный препарат', category: 'медикаменты', w:1, h:1, price:250, weight:0.05, desc:'Выводит радиацию.', radiationChange:-40 },
        { id: uuid(), name: 'Барвинок', category: 'медикаменты', w:1, h:1, price:200, weight:0.01, desc:'Ускоряет заживление.', bleedingStop:30 },
        // Еда
        { id: uuid(), name: 'Консервы', category: 'еда', w:1, h:1, price:150, weight:0.3, desc:'Банка тушёнки.', satietyRestore:60 },
        { id: uuid(), name: 'Хлеб', category: 'еда', w:1, h:1, price:50, weight:0.2, desc:'Буханка хлеба.', satietyRestore:20 },
        { id: uuid(), name: 'Колбаса', category: 'еда', w:1, h:1, price:120, weight:0.2, desc:'Копчёная колбаса.', satietyRestore:30 },
        { id: uuid(), name: 'Водка', category: 'еда', w:1, h:1, price:200, weight:0.5, desc:'Снижает радиацию.', healthRestore:1, satietyRestore:1, radiationChange:-30, intoxication:0.1 },
        { id: uuid(), name: 'Энергетик', category: 'еда', w:1, h:1, price:180, weight:0.3, desc:'Восстанавливает выносливость.', staminaBonus:100, satietyRestore:10 }
    ];
    saveToLocal();
}

// ========== ПРЕДУСТАНОВЛЕННЫЕ МУТАНТЫ ==========
function createDefaultMutants() {
    savedMutants = [
        { id: uuid(), name: 'Плоть', health:80, damage:15, bleeding:10, radiation:0, psi:0, img:'', loot:[] },
        { id: uuid(), name: 'Кабан', health:150, damage:25, bleeding:20, radiation:0, psi:0, img:'', loot:[] },
        { id: uuid(), name: 'Слепой пёс', health:60, damage:12, bleeding:5, radiation:0, psi:0, img:'', loot:[] },
        { id: uuid(), name: 'Псевдособака', health:90, damage:18, bleeding:15, radiation:0, psi:0, img:'', loot:[] },
        { id: uuid(), name: 'Тушкан', health:40, damage:8, bleeding:3, radiation:0, psi:0, img:'', loot:[] },
        { id: uuid(), name: 'Кровосос', health:300, damage:40, bleeding:30, radiation:0, psi:10, img:'', loot:[] },
        { id: uuid(), name: 'Снорк', health:200, damage:35, bleeding:25, radiation:5, psi:5, img:'', loot:[] },
        { id: uuid(), name: 'Бюрер', health:250, damage:30, bleeding:0, radiation:0, psi:30, img:'', loot:[] },
        { id: uuid(), name: 'Контролёр', health:400, damage:0, bleeding:0, radiation:0, psi:60, img:'', loot:[] },
        { id: uuid(), name: 'Псевдогигант', health:800, damage:80, bleeding:50, radiation:10, psi:10, img:'', loot:[] },
        { id: uuid(), name: 'Химера', health:600, damage:70, bleeding:40, radiation:0, psi:20, img:'', loot:[] },
        { id: uuid(), name: 'Зомби', health:120, damage:20, bleeding:0, radiation:20, psi:0, img:'', loot:[] }
    ];
    saveToLocal();
}

// ========== ПРЕДУСТАНОВЛЕННЫЕ АНОМАЛИИ ==========
function createDefaultAnomalies() {
    savedAnomalies = [
        { id: uuid(), name: 'Жарка', type:'burn', damage:20, radius:3, desc:'Термическая аномалия.', artifacts:[] },
        { id: uuid(), name: 'Электра', type:'shock', damage:25, radius:4, desc:'Электрическая аномалия.', artifacts:[] },
        { id: uuid(), name: 'Кисель', type:'chem', damage:15, radius:2, desc:'Кислотная аномалия.', artifacts:[] },
        { id: uuid(), name: 'Газировка', type:'chem', damage:12, radius:3, desc:'Облако ядовитых газов.', artifacts:[] },
        { id: uuid(), name: 'Воронка', type:'gravity', damage:30, radius:5, desc:'Гравитационная аномалия.', artifacts:[] },
        { id: uuid(), name: 'Карусель', type:'gravity', damage:35, radius:6, desc:'Вращающееся поле.', artifacts:[] },
        { id: uuid(), name: 'Трамплин', type:'gravity', damage:10, radius:3, desc:'Подбрасывает объекты.', artifacts:[] },
        { id: uuid(), name: 'Комета', type:'burn', damage:30, radius:2, desc:'Подвижная огненная аномалия.', artifacts:[] },
        { id: uuid(), name: 'Тесла', type:'shock', damage:30, radius:3, desc:'Подвижная электрическая аномалия.', artifacts:[] },
        { id: uuid(), name: 'Жгучий пух', type:'burn', damage:5, radius:2, desc:'Обжигающее растение.', artifacts:[] },
        { id: uuid(), name: 'Пространственный пузырь', type:'psy', damage:0, radius:5, desc:'Телепортирует объекты.', artifacts:[] }
    ];
    saveToLocal();
}

// ========== ПРЕДУСТАНОВЛЕННЫЕ NPC ==========
function createDefaultNPCs() {
    savedNPCs = [
        { id: uuid(), name: 'Сидорович', group:'Торговцы', phrases:['Привет, сталкер!'], questions:[{question:'Что слышно?', answer:'Тихо.'}], canTrade:true, canRepair:false, canJoin:false, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:10, img:'' },
        { id: uuid(), name: 'Волк', group:'Одиночки', phrases:['Здарова.'], questions:[], canTrade:false, canRepair:false, canJoin:true, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:0, img:'' },
        { id: uuid(), name: 'Сталкер-одиночка', group:'Одиночки', phrases:['Привет.'], questions:[], canTrade:false, canRepair:false, canJoin:true, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:0, img:'' },
        { id: uuid(), name: 'Бандит', group:'Бандиты', phrases:['Жизнь или кошелёк!'], questions:[], canTrade:false, canRepair:false, canJoin:false, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:0, img:'' },
        { id: uuid(), name: 'Долговец', group:'Долг', phrases:['Порядок в Зоне!'], questions:[], canTrade:false, canRepair:false, canJoin:true, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:0, img:'' },
        { id: uuid(), name: 'Свободовец', group:'Свобода', phrases:['Свобода!'], questions:[], canTrade:false, canRepair:false, canJoin:true, faction:null, reputation:0, rank:0, inventory:[], priceFactor:1.0, priceSpread:0, img:'' }
    ];
    saveToLocal();
}

// ========== РЕНДЕР ПРЕДМЕТОВ ==========
function renderAll() {
    document.querySelectorAll('.item').forEach(el => el.remove());
    inventoryItems.forEach(item => renderItem(item, inventoryEl));
    for (let slotId in equipmentItems) {
        const slotEl = document.getElementById(slotId);
        if (slotEl) renderItem(equipmentItems[slotId], slotEl, true);
    }
    updateWeight();
    calculateStats();
}

function renderItem(item, parent, isEquip = false) {
    const el = document.createElement('div');
    el.className = 'item';
    el.dataset.id = item.id;
    el.style.width = item.width * 50 + 'px';
    el.style.height = item.height * 50 + 'px';
    if (!isEquip) {
        el.style.left = item.x * 50 + 'px';
        el.style.top = item.y * 50 + 'px';
    }
    el.style.backgroundImage = item.img ? `url(${item.img})` : 'none';
    el.style.backgroundColor = item.img ? 'transparent' : '#555';
    if (!item.img) el.innerText = item.name;

    const conditionBar = document.createElement('div');
    conditionBar.style.position = 'absolute';
    conditionBar.style.bottom = '0';
    conditionBar.style.left = '0';
    conditionBar.style.height = '4px';
    if (item.category === 'оружие' && item.maxDurability) {
        const percent = (item.durability / item.maxDurability) * 100;
        conditionBar.style.width = percent + '%';
        conditionBar.style.background = percent > 60 ? '#5a9a5a' : (percent > 30 ? '#ffaa00' : '#bf5f5f');
    } else if ((item.category === 'броня' || item.category === 'шлем') && item.maxDurability) {
        const percent = (item.durability / item.maxDurability) * 100;
        conditionBar.style.width = percent + '%';
        conditionBar.style.background = percent > 60 ? '#5a9a5a' : (percent > 30 ? '#ffaa00' : '#bf5f5f');
    } else {
        conditionBar.style.width = item.condition + '%';
        conditionBar.style.background = item.condition > 60 ? '#5a9a5a' : (item.condition > 30 ? '#ffaa00' : '#bf5f5f');
    }
    el.appendChild(conditionBar);

    if (item.stack > 1) {
        const stackDiv = document.createElement('div');
        stackDiv.style.position = 'absolute';
        stackDiv.style.bottom = '2px';
        stackDiv.style.right = '4px';
        stackDiv.style.background = '#000000aa';
        stackDiv.style.color = 'white';
        stackDiv.style.fontSize = '10px';
        stackDiv.style.padding = '2px 4px';
        stackDiv.style.border = '1px solid #7a9a7a';
        stackDiv.innerText = 'x' + item.stack;
        el.appendChild(stackDiv);
    }

    let tooltipTimer;
    el.addEventListener('mouseenter', (e) => {
        tooltipTimer = setTimeout(() => {
            const tt = document.getElementById('tooltip');
            tt.style.display = 'block';
            tt.style.left = e.pageX + 15 + 'px';
            tt.style.top = e.pageY + 15 + 'px';
            tt.innerHTML = tooltipText(item);
        }, 500);
    });
    el.addEventListener('mouseleave', () => {
        clearTimeout(tooltipTimer);
        document.getElementById('tooltip').style.display = 'none';
    });

    el.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        startDrag(e, item, parent, isEquip);
    });

    el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        showContextMenu(e, item);
    });

    parent.appendChild(el);
}

function tooltipText(item) {
    let txt = `<b>${item.name}</b><br>`;
    txt += `Категория: ${item.category}<br>`;
    txt += `Вес: ${(item.weight * item.stack).toFixed(2)} кг<br>`;
    if (item.category === 'оружие' && item.maxDurability) {
        txt += `Прочность: ${item.durability}/${item.maxDurability}<br>`;
    } else if ((item.category === 'броня' || item.category === 'шлем') && item.maxDurability) {
        txt += `Состояние: ${item.durability}%<br>`;
    } else {
        txt += `Состояние: ${item.condition}%<br>`;
    }
    if (item.category === 'оружие') {
        txt += `Точность: ${item.accuracy}<br>Отдача: ${item.recoil}<br>Удобство: ${item.handling}<br>Патроны: ${item.ammo || '—'}<br>`;
    }
    if (item.category === 'броня' || item.category === 'шлем') {
        txt += `Термозащита: ${item.burnProt}<br>Электрозащита: ${item.shockProt}<br>Химзащита: ${item.chemProt}<br>Радиозащита: ${item.radProt}<br>Пси-защита: ${item.psyProt}<br>Гашение удара: ${item.strikeProt}<br>Крепкость: ${item.bulletProt}<br>Слоты: ${item.artefactSlots}<br>ПНВ: ${item.nightVision}`;
    }
    if (item.category === 'артефакт') {
        txt += `Бонус здоровья (за ход): ${item.healthBonus}<br>Бонус выносливости: ${item.staminaBonus}<br>Сопротивление радиации: ${item.radiationResist}<br>`;
        if (item.burnProt || item.shockProt || item.chemProt || item.radProt || item.psyProt || item.strikeProt || item.bulletProt) {
            txt += `Защиты: термо ${item.burnProt}, электро ${item.shockProt}, хим ${item.chemProt}, радио ${item.radProt}, пси ${item.psyProt}, удар ${item.strikeProt}, пули ${item.bulletProt}<br>`;
        }
    }
    if (item.category === 'еда' || item.category === 'медикаменты') {
        txt += `Здоровье: ${item.healthRestore}<br>Насыщение: ${item.satietyRestore}<br>Радиация: ${item.radiationChange}<br>Кровотечение: -${item.bleedingStop}<br>Опьянение: ${item.intoxication}<br>`;
    }
    if (item.desc) txt += `<i>${item.desc.substring(0, 50)}...</i>`;
    return txt;
}

// ========== DRAG & DROP ==========
let dragItem = null;
let dragElement = null;
let dragStartX, dragStartY;
let dragOffsetX, dragOffsetY;
let dragParent, dragIsEquip;
let dragOriginalSlot;

function startDrag(e, item, parent, isEquip) {
    let clientX, clientY;
    if (e.touches) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }

    dragItem = item;
    dragParent = parent;
    dragIsEquip = isEquip;
    dragOriginalSlot = isEquip ? parent.id : null;
    dragStartX = item.x;
    dragStartY = item.y;

    const rect = e.target.getBoundingClientRect();
    dragOffsetX = clientX - rect.left;
    dragOffsetY = clientY - rect.top;

    dragElement = e.target;
    dragElement.classList.add('dragging');
    dragElement.style.zIndex = 9999;

    if (!isEquip) {
        dragItem.clearGrid();
    }

    document.addEventListener('mousemove', dragMove);
    document.addEventListener('mouseup', dragEnd);
    document.addEventListener('touchmove', dragMove, { passive: false });
    document.addEventListener('touchend', dragEnd);
    document.addEventListener('touchcancel', dragEnd);
}

function dragMove(e) {
    if (!dragItem) return;
    e.preventDefault();
    let clientX, clientY;
    if (e.touches) {
        clientX = e.touches[0].clientX;
        clientY = e.touches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }
    dragElement.style.left = clientX - dragOffsetX + 'px';
    dragElement.style.top = clientY - dragOffsetY + 'px';
}

function dragEnd(e) {
    document.removeEventListener('mousemove', dragMove);
    document.removeEventListener('mouseup', dragEnd);
    document.removeEventListener('touchmove', dragMove);
    document.removeEventListener('touchend', dragEnd);
    document.removeEventListener('touchcancel', dragEnd);

    if (!dragItem) return;

    let clientX, clientY;
    if (e.changedTouches) {
        clientX = e.changedTouches[0].clientX;
        clientY = e.changedTouches[0].clientY;
    } else {
        clientX = e.clientX;
        clientY = e.clientY;
    }

    dragElement.classList.remove('dragging');
    dragElement.style.zIndex = '';

    const invRect = inventoryEl.getBoundingClientRect();
    if (clientX > invRect.right) {
        if (dragIsEquip) {
            delete equipmentItems[dragOriginalSlot];
        } else {
            inventoryItems = inventoryItems.filter(i => i.id !== dragItem.id);
        }
        dragItem = null;
        saveToLocal();
        renderAll();
        document.getElementById('tooltip').style.display = 'none';
        return;
    }

    let targetSlot = null;
    const slotElements = document.querySelectorAll('.slot');
    for (let slot of slotElements) {
        const r = slot.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
            targetSlot = slot;
            break;
        }
    }

    let placed = false;

    if (!targetSlot && clientX >= invRect.left && clientX <= invRect.right && clientY >= invRect.top && clientY <= invRect.bottom) {
        const x = Math.floor((clientX - invRect.left) / 50);
        const y = Math.floor((clientY - invRect.top) / 50);

        let stackTarget = null;
        for (let item of inventoryItems) {
            if (item.id === dragItem.id) continue;
            if (x >= item.x && x < item.x + item.width && y >= item.y && y < item.y + item.height) {
                stackTarget = item;
                break;
            }
        }
        if (stackTarget && canStack(dragItem, stackTarget)) {
            stackTarget.stack += dragItem.stack;
            if (stackTarget.stack > 9999) stackTarget.stack = 9999;
            if (dragIsEquip) {
                delete equipmentItems[dragOriginalSlot];
            } else {
                inventoryItems = inventoryItems.filter(i => i.id !== dragItem.id);
            }
            placed = true;
        } else if (dragItem.canPlace(x, y)) {
            if (dragIsEquip) {
                delete equipmentItems[dragOriginalSlot];
            } else {
                inventoryItems = inventoryItems.filter(i => i.id !== dragItem.id);
            }
            dragItem.place(x, y);
            inventoryItems.push(dragItem);
            placed = true;
        }
    }

    if (!placed && targetSlot) {
        const slotId = targetSlot.id;
        const slotInfo = getSlotInfo(slotId);
        if (slotInfo && slotInfo.categories.includes(dragItem.category) && dragItem.width <= slotInfo.w && dragItem.height <= slotInfo.h) {
            if (equipmentItems[slotId]) {
                const oldItem = equipmentItems[slotId];
                const free = findFreeSpace(oldItem.width, oldItem.height);
                if (free) {
                    oldItem.x = free.x;
                    oldItem.y = free.y;
                    inventoryItems.push(oldItem);
                    delete equipmentItems[slotId];
                    if (dragIsEquip) {
                        delete equipmentItems[dragOriginalSlot];
                    } else {
                        inventoryItems = inventoryItems.filter(i => i.id !== dragItem.id);
                    }
                    equipmentItems[slotId] = dragItem;
                    placed = true;
                } else {
                    alert('Нет места для старого предмета');
                }
            } else {
                if (dragIsEquip) {
                    delete equipmentItems[dragOriginalSlot];
                } else {
                    inventoryItems = inventoryItems.filter(i => i.id !== dragItem.id);
                }
                equipmentItems[slotId] = dragItem;
                placed = true;
            }
        }
    }

    if (!placed) {
        if (dragIsEquip) {
            equipmentItems[dragOriginalSlot] = dragItem;
        } else {
            dragItem.place(dragStartX, dragStartY);
            inventoryItems.push(dragItem);
        }
    }

    dragItem = null;
    saveToLocal();
    renderAll();
    document.getElementById('tooltip').style.display = 'none';
}

function canStack(item1, item2) {
    return item1.templateId && item1.templateId === item2.templateId &&
           item1.name === item2.name &&
           item1.w === item2.w && item1.h === item2.h &&
           item1.img === item2.img &&
           item1.category === item2.category;
}

function findFreeSpace(w, h) {
    for (let y = 0; y <= 10 - h; y++) {
        for (let x = 0; x <= 10 - w; x++) {
            let free = true;
            for (let dy = 0; dy < h; dy++) {
                for (let dx = 0; dx < w; dx++) {
                    if (grid[y + dy][x + dx]) { free = false; break; }
                }
                if (!free) break;
            }
            if (free) return { x, y };
        }
    }
    return null;
}

function getSlotInfo(slotId) {
    const map = {
        flashlightSlot: { w:2, h:1, categories: ['фонарь', 'прибор'] },
        helmetSlot:     { w:2, h:2, categories: ['шлем'] },
        pnvSlot:        { w:1, h:1, categories: ['пнв', 'прибор'] },
        armorSlot:      { w:2, h:3, categories: ['броня'] },
        detectorSlot:   { w:2, h:1, categories: ['детектор', 'прибор'] },
        pdaSlot:        { w:2, h:1, categories: ['кпк', 'прибор'] },
        artefact1Slot:  { w:1, h:1, categories: ['артефакт'] },
        artefact2Slot:  { w:1, h:1, categories: ['артефакт'] },
        artefact3Slot:  { w:1, h:1, categories: ['артефакт'] },
        artefact4Slot:  { w:1, h:1, categories: ['артефакт'] },
        artefact5Slot:  { w:1, h:1, categories: ['артефакт'] },
        weapon1Slot:    { w:7, h:2, categories: ['оружие'] },
        weapon2Slot:    { w:7, h:2, categories: ['оружие'] },
        pistolSlot:     { w:2, h:1, categories: ['оружие', 'пистолет'] },
        backpackSlot:   { w:2, h:2, categories: ['рюкзак', 'предмет'] },
        knifeSlot:      { w:2, h:1, categories: ['оружие', 'нож'] }
    };
    return map[slotId];
}

// ========== КОНТЕКСТНОЕ МЕНЮ ==========
function showContextMenu(e, item) {
    const menu = document.getElementById('contextMenu');
    menu.innerHTML = '';
    menu.style.display = 'block';
    menu.style.left = e.pageX + 'px';
    menu.style.top = e.pageY + 'px';

    const items = [];

    if (item.category === 'еда' || item.category === 'медикаменты') {
        items.push({ label: '💊 Использовать', action: () => useItem(item) });
    }

    items.push(
        { label: '❌ Удалить', action: () => {
            if (confirm('Удалить предмет?')) {
                if (equipmentItems[item.id]) delete equipmentItems[item.id];
                else inventoryItems = inventoryItems.filter(i => i.id !== item.id);
                saveToLocal();
                renderAll();
            }
        }}
    );

    if (item.stack > 1) {
        items.push({ label: '🔪 Разделить', action: () => splitStack(item) });
    }

    items.forEach(it => {
        const div = document.createElement('div');
        div.innerText = it.label;
        div.onclick = () => {
            it.action();
            menu.style.display = 'none';
        };
        menu.appendChild(div);
    });

    setTimeout(() => {
        document.addEventListener('click', function hide() {
            menu.style.display = 'none';
            document.removeEventListener('click', hide);
        }, { once: true });
    }, 10);
}

function splitStack(item) {
    if (item.stack <= 1) return;
    const maxSplit = item.stack - 1;
    const quantity = prompt(`Сколько предметов отделить? (1 - ${maxSplit})`, Math.floor(item.stack/2));
    if (quantity === null) return;
    const q = parseInt(quantity);
    if (isNaN(q) || q < 1 || q > maxSplit) {
        alert('Некорректное количество');
        return;
    }
    const newItem = new Item({ ...item, id: uuid(), templateId: item.templateId, stack: q });
    item.stack -= q;
    const free = findFreeSpace(newItem.width, newItem.height);
    if (free) {
        newItem.x = free.x;
        newItem.y = free.y;
        inventoryItems.push(newItem);
    } else {
        alert('Нет места');
        item.stack += q;
        return;
    }
    saveToLocal();
    renderAll();
}

function useItem(item) {
    const result = item.use();
    if (result === 'delete') {
        if (equipmentItems[item.id]) delete equipmentItems[item.id];
        else inventoryItems = inventoryItems.filter(i => i.id !== item.id);
    }
    saveToLocal();
    renderAll();
    logMessage(`Вы использовали ${item.name}.`);
}

// ========== ДОБАВЛЕНИЕ ПРЕДМЕТА ИЗ БИБЛИОТЕКИ ==========
function addToInventory(templateId) {
    const template = savedItems.find(i => i.id === templateId);
    if (!template) {
        alert('Шаблон не найден');
        return;
    }
    const newItem = new Item({
        ...template,
        id: uuid(),
        templateId: template.id,
        stack: template.stack || 1
    });
    const free = findFreeSpace(newItem.width, newItem.height);
    if (free) {
        newItem.x = free.x;
        newItem.y = free.y;
        inventoryItems.push(newItem);
        saveToLocal();
        renderAll();
        logMessage(`Предмет ${template.name} добавлен в инвентарь.`);
    } else {
        alert('Нет свободного места в инвентаре');
    }
}

// ========== БИБЛИОТЕКА ПРЕДМЕТОВ ==========
let currentLibraryType = 'items';

function openLibrary(type) {
    currentLibraryType = type;
    const titles = {
        items: 'Предметы',
        mutants: 'Мутанты',
        anomalies: 'Аномалии',
        npcs: 'NPC',
        factions: 'Группировки',
        locations: 'Локации'
    };
    document.getElementById('libraryTitle').innerText = 'Библиотека: ' + titles[type];
    
    const tabsDiv = document.getElementById('libraryTabs');
    tabsDiv.innerHTML = '';
    if (type === 'items') {
        const categories = ['все','оружие','патроны','броня','шлем','артефакт','прибор','еда','медикаменты','предмет'];
        categories.forEach(cat => {
            const btn = document.createElement('button');
            btn.className = 'library-tab' + (cat === 'все' ? ' active' : '');
            btn.dataset.cat = cat;
            btn.innerText = cat === 'все' ? 'Все' : cat;
            btn.onclick = () => {
                document.querySelectorAll('.library-tab').forEach(t => t.classList.remove('active'));
                btn.classList.add('active');
                renderLibrary(type, cat);
            };
            tabsDiv.appendChild(btn);
        });
    }
    
    renderLibrary(type);
    document.getElementById('libraryOverlay').style.display = 'flex';
}

function closeLibrary() {
    document.getElementById('libraryOverlay').style.display = 'none';
}

function renderLibrary(type, category = 'все') {
    const listDiv = document.getElementById('libraryList');
    listDiv.innerHTML = '';
    
    let items = [];
    switch (type) {
        case 'items': items = savedItems; break;
        case 'mutants': items = savedMutants; break;
        case 'anomalies': items = savedAnomalies; break;
        case 'npcs': items = savedNPCs; break;
        case 'factions': items = savedFactions; break;
        case 'locations': 
            items = Object.entries(locations).map(([id, loc]) => ({ id, ...loc }));
            break;
    }
    
    if (type === 'items' && category !== 'все') {
        items = items.filter(item => item.category === category);
    }
    
    items.forEach(item => {
        const div = document.createElement('div');
        div.className = 'library-item';
        
        let name = item.name || 'Без имени';
        if (type === 'locations') name = item.name || item.id;
        
        const imgSrc = item.img && item.img.startsWith('data:') ? item.img : '';
        div.innerHTML = `
            <img src="${imgSrc}">
            <div style="flex:1">${name}</div>
            <button onclick="editLibraryItem('${type}', '${item.id}')">✏️</button>
            <button onclick="deleteLibraryItem('${type}', '${item.id}')">❌</button>
            ${type === 'items' ? `<button onclick="addToInventory('${item.id}')">➕</button>` : ''}
        `;
        listDiv.appendChild(div);
    });
}

function editLibraryItem(type, id) {
    openUniversalEditor(type, id);
}

function deleteLibraryItem(type, id) {
    if (!confirm('Удалить?')) return;
    switch (type) {
        case 'items': savedItems = savedItems.filter(i => i.id !== id); break;
        case 'mutants': savedMutants = savedMutants.filter(m => m.id !== id); break;
        case 'anomalies': savedAnomalies = savedAnomalies.filter(a => a.id !== id); break;
        case 'npcs': savedNPCs = savedNPCs.filter(n => n.id !== id); break;
        case 'factions': savedFactions = savedFactions.filter(f => f.id !== id); break;
        case 'locations': delete locations[id]; break;
    }
    saveToLocal();
    renderLibrary(type, document.querySelector('.library-tab.active')?.dataset.cat || 'все');
}

function createNewLibraryItem() {
    openUniversalEditor(currentLibraryType);
}

// ========== УНИВЕРСАЛЬНЫЙ РЕДАКТОР ==========
let currentEditorType = null;
let currentEditorId = null;

const editorConfig = {
    items: {
        title: 'Предмет',
        fields: [
            { name: 'name', label: 'Название', type: 'text' },
            { name: 'category', label: 'Категория', type: 'select', options: ['оружие','патроны','броня','шлем','артефакт','прибор','еда','медикаменты','предмет'] },
            { name: 'w', label: 'Ширина', type: 'number', min:1 },
            { name: 'h', label: 'Высота', type: 'number', min:1 },
            { name: 'price', label: 'Цена', type: 'number' },
            { name: 'condition', label: 'Состояние %', type: 'number', max:100 },
            { name: 'weight', label: 'Вес', type: 'number', step:0.01 },
            { name: 'stack', label: 'Количество в стаке', type: 'number', min:1 },
            { name: 'desc', label: 'Описание', type: 'textarea' },
            { name: 'img', label: 'Изображение', type: 'file' }
        ]
    },
    mutants: {
        title: 'Мутант',
        fields: [
            { name: 'name', label: 'Имя', type: 'text' },
            { name: 'health', label: 'Здоровье', type: 'number', min:1 },
            { name: 'damage', label: 'Урон', type: 'number', min:0 },
            { name: 'bleeding', label: 'Кровотечение (0-100)', type: 'number', min:0, max:100 },
            { name: 'radiation', label: 'Радиация (0-100)', type: 'number', min:0, max:100 },
            { name: 'psi', label: 'Пси-урон (0-100)', type: 'number', min:0, max:100 },
            { name: 'img', label: 'Изображение', type: 'file' },
            { name: 'loot', label: 'Добыча', type: 'mutantLoot' }
        ]
    },
    anomalies: {
        title: 'Аномалия',
        fields: [
            { name: 'name', label: 'Название', type: 'text' },
            { name: 'type', label: 'Тип', type: 'select', options: ['burn','shock','chem','rad','psy','gravity'] },
            { name: 'damage', label: 'Урон', type: 'number', min:0 },
            { name: 'radius', label: 'Радиус', type: 'number', min:1 },
            { name: 'desc', label: 'Описание', type: 'textarea' },
            { name: 'artifacts', label: 'Возможные артефакты', type: 'multiselect', options: () => savedItems.filter(i => i.category === 'артефакт').map(i => ({ value: i.id, label: i.name })) }
        ]
    },
    npcs: {
        title: 'NPC',
        fields: [
            { name: 'name', label: 'Имя', type: 'text' },
            { name: 'group', label: 'Группировка', type: 'text' },
            { name: 'phrases', label: 'Фразы (каждая строка)', type: 'textarea' },
            { name: 'questions', label: 'Вопросы и ответы (вопрос|ответ)', type: 'textarea' },
            { name: 'canTrade', label: 'Может торговать', type: 'checkbox' },
            { name: 'canRepair', label: 'Может ремонтировать', type: 'checkbox' },
            { name: 'canJoin', label: 'Может присоединиться', type: 'checkbox' },
            { name: 'faction', label: 'Группировка', type: 'select', options: () => savedFactions.map(f => ({ value: f.id, label: f.name })) },
            { name: 'reputation', label: 'Репутация', type: 'number' },
            { name: 'rank', label: 'Ранг', type: 'number' },
            { name: 'inventory', label: 'Инвентарь', type: 'npcInventory' },
            { name: 'priceFactor', label: 'Коэффициент цен', type: 'number', step:0.1, min:0.1 },
            { name: 'priceSpread', label: 'Разброс цен (%)', type: 'number', min:0, max:100 },
            { name: 'img', label: 'Изображение', type: 'file' }
        ]
    },
    factions: {
        title: 'Группировка',
        fields: [
            { name: 'name', label: 'Название', type: 'text' },
            { name: 'relations', label: 'Отношения', type: 'factionRelations' },
            { name: 'locations', label: 'Локации (id через запятую)', type: 'text' },
            { name: 'playerRank', label: 'Ранг игрока', type: 'number', min:0 }
        ]
    },
    locations: {
        title: 'Локация',
        fields: [
            { name: 'name', label: 'Название', type: 'text' },
            { name: 'desc', label: 'Основное описание', type: 'textarea' },
            { name: 'descriptions', label: 'Варианты описаний (каждая строка)', type: 'textarea' },
            { name: 'background', label: 'Фоновое изображение', type: 'file' },
            { name: 'possibleItems', label: 'Предметы на локации', type: 'locationItems' },
            { name: 'possibleMutants', label: 'Мутанты', type: 'mutantsSelect' },
            { name: 'possibleAnomalies', label: 'Аномалии', type: 'anomaliesSelect' },
            { name: 'enemyChance', label: 'Шанс появления мутанта (%)', type: 'number', min:0, max:100 },
            { name: 'anomalyChance', label: 'Шанс появления аномалии (%)', type: 'number', min:0, max:100 }
        ]
    }
};

function openUniversalEditor(type, id = null) {
    currentEditorType = type;
    currentEditorId = id;
    const config = editorConfig[type];
    document.getElementById('editorTitle').innerText = (id ? 'Редактирование' : 'Создание') + ' ' + config.title;
    
    let data = {};
    if (id) {
        switch (type) {
            case 'items': data = savedItems.find(i => i.id === id); break;
            case 'mutants': data = savedMutants.find(m => m.id === id); break;
            case 'anomalies': data = savedAnomalies.find(a => a.id === id); break;
            case 'npcs': data = savedNPCs.find(n => n.id === id); break;
            case 'factions': data = savedFactions.find(f => f.id === id); break;
            case 'locations': data = locations[id]; break;
        }
    }
    
    const container = document.getElementById('editorFields');
    container.innerHTML = '';
    
    config.fields.forEach(field => {
        const wrapper = document.createElement('div');
        wrapper.className = 'editor-field';
        
        const label = document.createElement('label');
        label.innerText = field.label;
        wrapper.appendChild(label);
        
        if (field.type === 'factionRelations') {
            const relDiv = document.createElement('div');
            relDiv.className = 'faction-relations-editor';
            const otherFactions = savedFactions.filter(f => f.id !== id);
            otherFactions.forEach(f => {
                const row = document.createElement('div');
                row.className = 'faction-relations-row';
                row.innerHTML = `
                    <span>${f.name}</span>
                    <input type="number" id="rel_${f.id}" min="-5000" max="5000" step="100" value="${(data && data.relations && data.relations[f.id]) || 0}">
                `;
                relDiv.appendChild(row);
            });
            wrapper.appendChild(relDiv);
        } else if (field.type === 'locationItems') {
            const itemsContainer = document.createElement('div');
            itemsContainer.id = `field_${field.name}`;
            itemsContainer.className = 'location-items-editor';
            const addBtn = document.createElement('button');
            addBtn.innerText = '➕ Добавить предмет';
            addBtn.type = 'button';
            addBtn.onclick = () => addLocationItemRow(itemsContainer);
            itemsContainer.appendChild(addBtn);
            if (data && data.possibleItems) {
                data.possibleItems.forEach(entry => addLocationItemRow(itemsContainer, entry));
            }
            wrapper.appendChild(itemsContainer);
        } else if (field.type === 'file') {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = 'image/*';
            input.id = `field_${field.name}`;
            wrapper.appendChild(input);
        } else {
            let input;
            switch (field.type) {
                case 'text':
                    input = document.createElement('input');
                    input.type = 'text';
                    if (data) input.value = data[field.name] || '';
                    break;
                case 'number':
                    input = document.createElement('input');
                    input.type = 'number';
                    if (field.min !== undefined) input.min = field.min;
                    if (field.max !== undefined) input.max = field.max;
                    if (field.step !== undefined) input.step = field.step;
                    if (data) input.value = data[field.name] || 0;
                    break;
                case 'textarea':
                    input = document.createElement('textarea');
                    if (data) input.value = data[field.name] || '';
                    break;
                case 'checkbox':
                    input = document.createElement('input');
                    input.type = 'checkbox';
                    if (data) input.checked = data[field.name] || false;
                    break;
                case 'select':
                    input = document.createElement('select');
                    let options = typeof field.options === 'function' ? field.options() : field.options;
                    options.forEach(opt => {
                        const option = document.createElement('option');
                        if (typeof opt === 'object') {
                            option.value = opt.value;
                            option.text = opt.label;
                        } else {
                            option.value = opt;
                            option.text = opt;
                        }
                        if (data && data[field.name] === option.value) option.selected = true;
                        input.appendChild(option);
                    });
                    break;
                case 'multiselect':
                    input = document.createElement('select');
                    input.multiple = true;
                    let multOpts = typeof field.options === 'function' ? field.options() : field.options;
                    multOpts.forEach(opt => {
                        const option = document.createElement('option');
                        option.value = opt.value;
                        option.text = opt.label;
                        if (data && data[field.name] && data[field.name].includes(opt.value)) option.selected = true;
                        input.appendChild(option);
                    });
                    break;
                default:
                    input = document.createElement('input');
                    input.type = 'text';
            }
            if (input) {
                input.id = `field_${field.name}`;
                wrapper.appendChild(input);
            }
        }
        container.appendChild(wrapper);
    });
    
    document.getElementById('universalEditor').style.display = 'flex';
}

function addLocationItemRow(container, entry = null) {
    const row = document.createElement('div');
    row.className = 'location-item-row';
    row.style.display = 'flex';
    row.style.gap = '5px';
    row.style.marginBottom = '5px';
    
    const select = document.createElement('select');
    select.innerHTML = '<option value="">-- Выберите предмет --</option>';
    savedItems.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.text = `${item.name}`;
        select.appendChild(opt);
    });
    if (entry) select.value = entry.id;
    
    const chanceInput = document.createElement('input');
    chanceInput.type = 'number';
    chanceInput.placeholder = 'Шанс %';
    chanceInput.min = 0;
    chanceInput.max = 100;
    chanceInput.value = entry ? entry.chance : 30;
    chanceInput.style.width = '70px';
    
    const removeBtn = document.createElement('button');
    removeBtn.innerText = '❌';
    removeBtn.onclick = () => row.remove();
    
    row.appendChild(select);
    row.appendChild(chanceInput);
    row.appendChild(removeBtn);
    
    container.insertBefore(row, container.lastChild);
}

function closeUniversalEditor() {
    document.getElementById('universalEditor').style.display = 'none';
}

async function saveUniversalEditor() {
    const config = editorConfig[currentEditorType];
    const formData = {};
    const filePromises = [];

    config.fields.forEach(field => {
        if (field.type === 'factionRelations' || field.type === 'locationItems' || field.type === 'mutantLoot' || field.type === 'npcInventory') {
            return;
        }
        const input = document.getElementById(`field_${field.name}`);
        if (!input) return;

        if (field.type === 'file') {
            const file = input.files[0];
            if (file) {
                const promise = new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        formData[field.name] = e.target.result;
                        resolve();
                    };
                    reader.readAsDataURL(file);
                });
                filePromises.push(promise);
            }
        } else {
            switch (field.type) {
                case 'checkbox':
                    formData[field.name] = input.checked;
                    break;
                case 'number':
                    formData[field.name] = parseFloat(input.value) || 0;
                    break;
                case 'multiselect':
                    formData[field.name] = Array.from(input.selectedOptions).map(opt => opt.value);
                    break;
                default:
                    formData[field.name] = input.value;
            }
        }
    });

    await Promise.all(filePromises);

    config.fields.forEach(field => {
        if (field.type === 'factionRelations') {
            const relations = {};
            const otherFactions = savedFactions.filter(f => f.id !== currentEditorId);
            otherFactions.forEach(f => {
                const input = document.getElementById(`rel_${f.id}`);
                if (input) {
                    relations[f.id] = parseInt(input.value) || 0;
                }
            });
            formData.relations = relations;
        }
        if (field.type === 'locationItems') {
            const container = document.getElementById(`field_${field.name}`);
            if (!container) return;
            const rows = container.querySelectorAll('.location-item-row');
            const items = [];
            rows.forEach(row => {
                const select = row.querySelector('select');
                const chance = row.querySelector('input');
                if (select && select.value) {
                    items.push({
                        id: select.value,
                        chance: parseInt(chance.value) || 0
                    });
                }
            });
            formData.possibleItems = items;
        }
        // Здесь можно добавить обработку mutantLoot и npcInventory, если они реализованы
    });

    if (currentEditorId) {
        formData.id = currentEditorId;
    } else {
        formData.id = uuid();
    }

    let finalData = formData;
    if (currentEditorId) {
        let oldData;
        switch (currentEditorType) {
            case 'items': oldData = savedItems.find(i => i.id === currentEditorId); break;
            case 'mutants': oldData = savedMutants.find(m => m.id === currentEditorId); break;
            case 'anomalies': oldData = savedAnomalies.find(a => a.id === currentEditorId); break;
            case 'npcs': oldData = savedNPCs.find(n => n.id === currentEditorId); break;
            case 'factions': oldData = savedFactions.find(f => f.id === currentEditorId); break;
            case 'locations': oldData = locations[currentEditorId]; break;
        }
        if (oldData) {
            finalData = { ...oldData, ...formData };
        }
    }

    switch (currentEditorType) {
        case 'items':
            if (currentEditorId) {
                const index = savedItems.findIndex(i => i.id === currentEditorId);
                if (index !== -1) savedItems[index] = finalData;
            } else {
                savedItems.push(finalData);
            }
            break;
        case 'mutants':
            if (currentEditorId) {
                const index = savedMutants.findIndex(m => m.id === currentEditorId);
                if (index !== -1) savedMutants[index] = finalData;
            } else {
                savedMutants.push(finalData);
            }
            break;
        case 'anomalies':
            if (currentEditorId) {
                const index = savedAnomalies.findIndex(a => a.id === currentEditorId);
                if (index !== -1) savedAnomalies[index] = finalData;
            } else {
                savedAnomalies.push(finalData);
            }
            break;
        case 'npcs':
            if (currentEditorId) {
                const index = savedNPCs.findIndex(n => n.id === currentEditorId);
                if (index !== -1) savedNPCs[index] = finalData;
            } else {
                savedNPCs.push(finalData);
            }
            break;
        case 'factions':
            if (currentEditorId) {
                const index = savedFactions.findIndex(f => f.id === currentEditorId);
                if (index !== -1) savedFactions[index] = finalData;
            } else {
                savedFactions.push(finalData);
            }
            break;
        case 'locations':
            locations[currentEditorId] = finalData;
            break;
    }

    saveToLocal();
    closeUniversalEditor();
    if (document.getElementById('libraryOverlay').style.display === 'flex') {
        renderLibrary(currentLibraryType);
    }
    alert('Сохранено!');
}

// ========== ИГРОВЫЕ ФУНКЦИИ ==========
function logMessage(msg) {
    gameState.log.push(msg);
    if (gameState.log.length > 20) gameState.log.shift();
    const logDiv = document.getElementById('gameLog');
    logDiv.innerHTML = gameState.log.map(m => `<p>${m}</p>`).join('');
    logDiv.scrollTop = logDiv.scrollHeight;
}

function applyEffects() {
    if (character.bleeding > 0) {
        character.health -= character.bleeding / 10;
        if (character.health < 0) character.health = 0;
    }
    if (character.radiation > 0) {
        character.health -= character.radiation / 20;
        if (character.health < 0) character.health = 0;
    }
    if (character.psiHealth < 100) {
        character.psiHealth += 1;
        if (character.psiHealth > 100) character.psiHealth = 100;
    }
    for (let slot in equipmentItems) {
        if (slot.startsWith('artefact')) {
            let art = equipmentItems[slot];
            if (art.healthBonus > 0) {
                character.health += art.healthBonus / 10;
                if (character.health > 100) character.health = 100;
            }
            if (art.staminaBonus > 0) {
                character.stamina += art.staminaBonus / 10;
                if (character.stamina > 100) character.stamina = 100;
            }
            if (art.radiationResist > 0) {
                character.radiation -= art.radiationResist / 10;
                if (character.radiation < 0) character.radiation = 0;
            }
        }
    }
    calculateStats();
}

function generateLocationItems() {
    const loc = locations[gameState.location];
    if (!loc) return;
    gameState.locationItems = [];
    const possible = loc.possibleItems || [];
    const MAX_ITEMS = 3;
    for (let i = 0; i < possible.length && gameState.locationItems.length < MAX_ITEMS; i++) {
        const entry = possible[i];
        if (Math.random() * 100 < entry.chance) {
            const template = savedItems.find(t => t.id === entry.id);
            if (template) gameState.locationItems.push(template);
        }
    }
    if (Math.random() * 100 < (loc.enemyChance || 30)) {
        const mutantIds = loc.possibleMutants || [];
        if (mutantIds.length > 0) {
            const mutantId = mutantIds[Math.floor(Math.random() * mutantIds.length)];
            const mutantTemplate = savedMutants.find(m => m.id === mutantId);
            if (mutantTemplate) {
                gameState.locationEnemy = {
                    ...mutantTemplate,
                    id: mutantTemplate.id,
                    maxHealth: mutantTemplate.health,
                    health: mutantTemplate.health,
                    bleeding: mutantTemplate.bleeding || 0,
                    radiation: mutantTemplate.radiation || 0,
                    psi: mutantTemplate.psi || 0,
                    loot: mutantTemplate.loot || []
                };
            } else {
                gameState.locationEnemy = null;
            }
        } else {
            gameState.locationEnemy = null;
        }
    } else {
        gameState.locationEnemy = null;
    }
    gameState.locationAnomaly = null;
    if (Math.random() * 100 < (loc.anomalyChance || 0)) {
        const anomalyIds = loc.possibleAnomalies || [];
        if (anomalyIds.length > 0) {
            const anomalyId = anomalyIds[Math.floor(Math.random() * anomalyIds.length)];
            const anomalyTemplate = savedAnomalies.find(a => a.id === anomalyId);
            if (anomalyTemplate) {
                gameState.locationAnomaly = { ...anomalyTemplate };
            }
        }
    }
    gameState.locationNPC = null;
    if (loc.possibleNPCs && loc.possibleNPCs.length > 0) {
        const npcEntry = loc.possibleNPCs[Math.floor(Math.random() * loc.possibleNPCs.length)];
        const npcTemplate = savedNPCs.find(n => n.id === npcEntry.id);
        if (npcTemplate && Math.random() * 100 < (npcEntry.chance || 100)) {
            gameState.locationNPC = { ...npcTemplate, id: npcTemplate.id };
        }
    }
    const bgDiv = document.getElementById('location-background');
    if (loc.background) {
        bgDiv.style.backgroundImage = `url('${loc.background}')`;
    } else {
        bgDiv.style.backgroundImage = '';
    }
}

function lookAround() {
    advanceTime(1);
    const loc = locations[gameState.location];
    let description = loc.desc;
    if (loc.descriptions && loc.descriptions.length > 0) {
        description = loc.descriptions[Math.floor(Math.random() * loc.descriptions.length)];
    }
    let msg = `[${getTimeString()}] Вы осматриваетесь в локации "${loc.name}". ${description}`;
    
    let eventRoll = Math.random() * 100;
    
    if (eventRoll < 20) {
        if (!gameState.locationEnemy && loc.possibleMutants && loc.possibleMutants.length > 0) {
            const mutantId = loc.possibleMutants[Math.floor(Math.random() * loc.possibleMutants.length)];
            const mutantTemplate = savedMutants.find(m => m.id === mutantId);
            if (mutantTemplate) {
                gameState.locationEnemy = {
                    ...mutantTemplate,
                    id: mutantTemplate.id,
                    maxHealth: mutantTemplate.health,
                    health: mutantTemplate.health,
                    bleeding: mutantTemplate.bleeding || 0,
                    radiation: mutantTemplate.radiation || 0,
                    psi: mutantTemplate.psi || 0,
                    loot: mutantTemplate.loot || []
                };
                msg += `\nВнимание! Появился мутант: ${mutantTemplate.name}.`;
            }
        } else if (gameState.locationEnemy) {
            msg += `\nВы замечаете, что мутант ${gameState.locationEnemy.name} всё ещё здесь.`;
        }
    } else if (eventRoll < 35) {
        if (!gameState.locationAnomaly && loc.possibleAnomalies && loc.possibleAnomalies.length > 0) {
            const anomalyId = loc.possibleAnomalies[Math.floor(Math.random() * loc.possibleAnomalies.length)];
            const anomalyTemplate = savedAnomalies.find(a => a.id === anomalyId);
            if (anomalyTemplate) {
                gameState.locationAnomaly = { ...anomalyTemplate };
                msg += `\nВы замечаете новую аномалию: ${anomalyTemplate.name}.`;
            }
        } else if (gameState.locationAnomaly) {
            msg += `\nАномалия ${gameState.locationAnomaly.name} по-прежнему здесь.`;
        }
    } else if (eventRoll < 45) {
        if (loc.possibleItems && loc.possibleItems.length > 0) {
            const possible = loc.possibleItems.filter(entry => Math.random() * 100 < entry.chance);
            if (possible.length > 0) {
                const entry = possible[Math.floor(Math.random() * possible.length)];
                const template = savedItems.find(t => t.id === entry.id);
                if (template) {
                    gameState.locationItems.push(template);
                    msg += `\nВы нашли на земле: ${template.name}.`;
                }
            } else {
                msg += `\nНичего интересного не видно.`;
            }
        } else {
            msg += `\nЗдесь ничего нет.`;
        }
    } else {
        msg += `\nВокруг тихо и спокойно.`;
    }

    logMessage(msg);
    renderAll();
    updateControls();
}

function updateControls() {
    const controls = document.getElementById('gameControls');
    while (controls.children.length > 1) {
        controls.removeChild(controls.lastChild);
    }
    if (gameState.locationEnemy) {
        const btn = document.createElement('button');
        btn.innerText = 'ℹ️ Инфо о мутанте';
        btn.onclick = () => showMutantInfo(gameState.locationEnemy);
        controls.appendChild(btn);
        const btn1 = document.createElement('button');
        btn1.innerText = '⚔️ Атака (осн.)';
        btn1.onclick = () => attackSlot('weapon1');
        controls.appendChild(btn1);
        const btn2 = document.createElement('button');
        btn2.innerText = '⚔️ Атака (втор.)';
        btn2.onclick = () => attackSlot('weapon2');
        controls.appendChild(btn2);
        const btn3 = document.createElement('button');
        btn3.innerText = '🔪 Рукопашная';
        btn3.onclick = () => attackMelee();
        controls.appendChild(btn3);
    }
    if (gameState.locationAnomaly) {
        const btn = document.createElement('button');
        btn.innerText = '⚠️ Исследовать аномалию';
        btn.onclick = () => openAnomalyInfo(gameState.locationAnomaly);
        controls.appendChild(btn);
    }
    if (gameState.locationNPC) {
        const btn = document.createElement('button');
        btn.innerText = '💬 Поговорить';
        btn.onclick = () => startNPCDialog(gameState.locationNPC);
        controls.appendChild(btn);
    }
    if (gameState.locationItems && gameState.locationItems.length > 0) {
        const btn = document.createElement('button');
        btn.innerText = '📦 Подобрать предметы';
        btn.onclick = pickupItems;
        controls.appendChild(btn);
    }
    const loc = locations[gameState.location];
    for (let dir in loc.exits) {
        const exit = loc.exits[dir];
        const btn = document.createElement('button');
        btn.innerText = exit.label;
        btn.onclick = () => move(dir);
        controls.appendChild(btn);
    }
}

function move(direction) {
    const loc = locations[gameState.location];
    if (!loc.exits[direction]) {
        logMessage('Туда нельзя пройти.');
        return;
    }
    const target = loc.exits[direction].target;
    gameState.location = target;
    generateLocationItems();
    logMessage(`Вы переместились в локацию "${locations[target].name}".`);
    applyEffects();
    lookAround();
}

function attackSlot(slotName) {
    let weapon = null;
    if (slotName === 'weapon1') weapon = equipmentItems.weapon1Slot;
    else if (slotName === 'weapon2') weapon = equipmentItems.weapon2Slot;
    if (!weapon) {
        logMessage('Нет оружия в слоте.');
        return;
    }
    if (weapon.durability <= 0) {
        logMessage('Оружие сломано!');
        return;
    }
    if (!consumeAmmo(weapon)) return;
    performAttack(weapon);
}

function attackMelee() {
    let weapon = equipmentItems.knifeSlot || equipmentItems.extraSlot;
    performAttack(weapon, true);
}

function performAttack(weapon, melee = false) {
    if (!gameState.locationEnemy) {
        logMessage('Здесь некого атаковать.');
        return;
    }
    let enemy = gameState.locationEnemy;
    let damage;
    if (weapon && weapon.category === 'оружие') {
        damage = 10 + Math.floor(Math.random() * 20);
        logMessage(`Вы атакуете ${enemy.name} из ${weapon.name} и наносите ${damage} урона.`);
    } else {
        damage = 1 + Math.floor(Math.random() * 5);
        logMessage(`Вы бьёте кулаками, нанося ${damage} урона.`);
    }
    enemy.health -= damage;
    if (enemy.health <= 0) {
        logMessage(`Вы победили ${enemy.name}!`);
        generateMutantLoot(enemy);
        gameState.locationEnemy = null;
        if (mutantInfoOpen) closeMutantInfo();
        saveToLocal();
        renderAll();
        applyEffects();
        lookAround();
        return;
    }
    if (mutantInfoOpen) {
        updateMutantInfo(enemy);
    }
    let enemyDamage = enemy.damage;
    let armor = equipmentItems.armorSlot;
    if (armor && armor.bulletProt) {
        enemyDamage = Math.max(1, enemyDamage - armor.bulletProt / 10);
        let wear = Math.floor(enemyDamage / 3) + 1;
        armor.decreaseDurability(wear);
        if (armor.durability <= 0) {
            logMessage('Ваша броня разрушена!');
        }
    }
    character.health -= enemyDamage;

    character.bleeding += enemy.bleeding || 0;
    character.radiation += enemy.radiation || 0;
    character.psiHealth -= enemy.psi || 0;

    if (character.bleeding > 100) character.bleeding = 100;
    if (character.radiation > 100) character.radiation = 100;
    if (character.psiHealth < 0) character.psiHealth = 0;
    if (character.health < 0) character.health = 0;

    if (character.health <= 0) {
        logMessage(`Вы погибли... Игра окончена.`);
        document.querySelectorAll('.game-controls button').forEach(b => b.disabled = true);
    } else {
        logMessage(`${enemy.name} атакует вас, нанося ${enemyDamage.toFixed(1)} урона, кровотечение +${enemy.bleeding||0}, радиация +${enemy.radiation||0}, пси-урон +${enemy.psi||0}.`);
    }
    saveToLocal();
    renderAll();
    updateControls();
}

function generateMutantLoot(mutant) {
    if (!mutant.loot) return;
    mutant.loot.forEach(entry => {
        if (Math.random() * 100 < entry.chance) {
            let count = entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
            let template = savedItems.find(i => i.id === entry.itemId);
            if (template) {
                for (let i = 0; i < count; i++) {
                    gameState.locationItems.push({ ...template });
                }
            }
        }
    });
}

function showMutantInfo(mutant) {
    mutantInfoOpen = true;
    updateMutantInfo(mutant);
    document.getElementById('mutantInfoWindow').style.display = 'flex';
}

function updateMutantInfo(mutant) {
    if (!mutant) return;
    document.getElementById('mutantInfoName').innerText = mutant.name || 'Неизвестный мутант';
    document.getElementById('mutantInfoImage').src = mutant.img || '';
    const maxHealth = mutant.maxHealth || mutant.health;
    const currentHealth = mutant.health;
    document.getElementById('mutantInfoHealth').innerText = currentHealth;
    document.getElementById('mutantInfoMaxHealth').innerText = maxHealth;
    document.getElementById('mutantInfoHealthBar').style.width = (currentHealth / maxHealth * 100) + '%';
    document.getElementById('mutantInfoDamage').innerText = mutant.damage || 0;
    document.getElementById('mutantInfoBleeding').innerText = mutant.bleeding || 0;
    document.getElementById('mutantInfoRadiation').innerText = mutant.radiation || 0;
    document.getElementById('mutantInfoPsi').innerText = mutant.psi || 0;
}

function closeMutantInfo() {
    mutantInfoOpen = false;
    document.getElementById('mutantInfoWindow').style.display = 'none';
}

function openAnomalyInfo(anomaly) {
    currentAnomaly = anomaly;
    document.getElementById('anomalyInfoName').innerText = anomaly.name;
    document.getElementById('anomalyInfoImage').src = anomaly.img || '';
    document.getElementById('anomalyInfoDesc').innerText = anomaly.desc || '';
    document.getElementById('anomalyInfoType').innerText = `Тип: ${anomaly.type}`;
    document.getElementById('anomalyInfoDamage').innerText = anomaly.damage;
    document.getElementById('anomalyInfoRadius').innerText = anomaly.radius;
    const artNames = (anomaly.artifacts || []).map(id => {
        const art = savedItems.find(i => i.id === id);
        return art ? art.name : '';
    }).filter(n => n).join(', ');
    document.getElementById('anomalyInfoArtifacts').innerText = artNames || 'нет';
    document.getElementById('anomalyInfoWindow').style.display = 'flex';
}

function closeAnomalyInfo() {
    document.getElementById('anomalyInfoWindow').style.display = 'none';
}

function anomalyAction(action) {
    if (!currentAnomaly) return;
    const anomaly = currentAnomaly;
    if (action === 'leave') {
        logMessage('Вы решаете не рисковать и уходите от аномалии.');
        closeAnomalyInfo();
        return;
    }
    if (action === 'search') {
        if (Math.random() < 0.5) {
            if (anomaly.artifacts && anomaly.artifacts.length > 0) {
                const artId = anomaly.artifacts[Math.floor(Math.random() * anomaly.artifacts.length)];
                const artTemplate = savedItems.find(i => i.id === artId);
                if (artTemplate) {
                    const newItem = new Item({ ...artTemplate, id: uuid(), templateId: artTemplate.id, stack: 1 });
                    const free = findFreeSpace(newItem.width, newItem.height);
                    if (free) {
                        newItem.x = free.x;
                        newItem.y = free.y;
                        inventoryItems.push(newItem);
                        logMessage(`Вы нашли артефакт: ${artTemplate.name}!`);
                    } else {
                        logMessage('Вы нашли артефакт, но нет места в инвентаре!');
                    }
                } else {
                    logMessage('Не удалось найти артефакт (ошибка данных).');
                }
            } else {
                logMessage('В этой аномалии нет артефактов.');
            }
        } else {
            logMessage('Вы не нашли артефакт и попали под удар аномалии!');
            applyAnomalyDamage(anomaly);
        }
    } else if (action === 'avoid') {
        if (Math.random() < 0.5) {
            logMessage('Вам удалось обойти аномалию без урона.');
        } else {
            logMessage('Вы не смогли обойти аномалию и получили урон!');
            applyAnomalyDamage(anomaly);
        }
    }
    closeAnomalyInfo();
    renderAll();
}

function applyAnomalyDamage(anomaly) {
    let damage = anomaly.damage;
    let protection = 0;
    const armor = equipmentItems.armorSlot;
    if (armor) {
        if (anomaly.type === 'burn') protection = armor.burnProt || 0;
        else if (anomaly.type === 'shock') protection = armor.shockProt || 0;
        else if (anomaly.type === 'chem') protection = armor.chemProt || 0;
        else if (anomaly.type === 'rad') protection = armor.radProt || 0;
        else if (anomaly.type === 'psy') protection = armor.psyProt || 0;
        else if (anomaly.type === 'gravity') protection = armor.strikeProt || 0;
        if (protection < 100) {
            let wear = Math.floor(damage / 5) + 1;
            armor.decreaseDurability(wear);
            if (armor.durability <= 0) {
                logMessage('Ваша броня разрушена аномалией!');
            }
        }
    }
    if (protection >= 100) {
        logMessage('Ваша броня полностью защитила от аномалии.');
        return;
    }
    damage = Math.max(1, damage * (1 - protection / 100));
    character.health -= damage;
    if (character.health <= 0) {
        character.health = 0;
        logMessage('Вы погибли в аномалии...');
        document.querySelectorAll('.game-controls button').forEach(b => b.disabled = true);
    } else {
        logMessage(`Аномалия нанесла ${Math.round(damage)} урона.`);
    }
}

function pickupItems() {
    let picked = 0;
    gameState.locationItems.forEach(template => {
        const newItem = new Item({ 
            ...template, 
            id: uuid(), 
            templateId: template.id, 
            stack: template.stack || 1 
        });
        const free = findFreeSpace(newItem.width, newItem.height);
        if (free) {
            newItem.x = free.x;
            newItem.y = free.y;
            inventoryItems.push(newItem);
            picked++;
        } else {
            logMessage(`Не удалось подобрать ${template.name}: нет места.`);
        }
    });
    if (picked > 0) {
        gameState.locationItems = [];
        logMessage(`Подобрано предметов: ${picked}`);
        saveToLocal();
        renderAll();
        updateControls();
    }
}

function consumeAmmo(weapon) {
    if (!weapon || !weapon.ammo) return true;
    if (weapon.durability <= 0) {
        logMessage('Оружие сломано!');
        return false;
    }
    for (let item of inventoryItems) {
        if (item.category === 'патроны' && item.name === weapon.ammo) {
            item.stack--;
            if (item.stack <= 0) {
                inventoryItems = inventoryItems.filter(i => i.id !== item.id);
            }
            let broken = weapon.decreaseDurability();
            if (broken) {
                logMessage('Ваше оружие сломалось!');
            }
            renderAll();
            return true;
        }
    }
    logMessage('Нет патронов!');
    return false;
}

// ========== ГЛАВНОЕ МЕНЮ И СОХРАНЕНИЯ ==========
const SAVE_KEYS = ['save_0', 'save_1', 'save_2', 'save_3'];

function showMainMenu() {
    document.getElementById('mainMenuOverlay').style.display = 'flex';
    document.getElementById('newGameMenu').style.display = 'none';
    document.getElementById('loadGameMenu').style.display = 'none';
    document.getElementById('settingsMenu').style.display = 'none';
    document.querySelector('.toolbar').style.display = 'none';
    document.querySelector('.bottom-buttons').style.display = 'none';
}

function hideMainMenu() {
    document.getElementById('mainMenuOverlay').style.display = 'none';
    document.querySelector('.toolbar').style.display = 'flex';
    document.querySelector('.bottom-buttons').style.display = 'flex';
}

function showNewGameMenu() {
    document.getElementById('mainMenuOverlay').style.display = 'none';
    document.getElementById('newGameMenu').style.display = 'flex';
    const factionSelect = document.getElementById('newCharFaction');
    factionSelect.innerHTML = '<option value="">Без группировки</option>';
    savedFactions.forEach(f => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.name;
        factionSelect.appendChild(opt);
    });
}

function showLoadGameMenu() {
    document.getElementById('mainMenuOverlay').style.display = 'none';
    document.getElementById('loadGameMenu').style.display = 'flex';
    renderSaveSlots();
}

function showSettingsMenu() {
    document.getElementById('mainMenuOverlay').style.display = 'none';
    document.getElementById('settingsMenu').style.display = 'flex';
}

function backToMainMenu() {
    document.getElementById('newGameMenu').style.display = 'none';
    document.getElementById('loadGameMenu').style.display = 'none';
    document.getElementById('settingsMenu').style.display = 'none';
    document.getElementById('mainMenuOverlay').style.display = 'flex';
}

function exitGame() {
    alert('Выход из игры (заглушка)');
}

function createNewCharacter() {
    const name = document.getElementById('newCharName').value.trim() || 'Сталкер';
    const factionId = document.getElementById('newCharFaction').value;
    const fileInput = document.getElementById('newCharAvatar');
    const file = fileInput.files[0];
    
    character.name = name;
    character.group = factionId ? (savedFactions.find(f => f.id === factionId)?.name || 'Одиночка') : 'Одиночка';
    playerFaction = factionId || null;
    
    if (file) {
        const reader = new FileReader();
        reader.onload = () => {
            character.img = reader.result;
            document.getElementById('charImg').src = reader.result;
            startNewGame();
        };
        reader.readAsDataURL(file);
    } else {
        character.img = 'https://i.imgur.com/4LGAZ8t.png';
        document.getElementById('charImg').src = character.img;
        startNewGame();
    }
}

function findFirstEmptySaveSlot() {
    for (let i = 0; i < SAVE_KEYS.length; i++) {
        if (!localStorage.getItem(SAVE_KEYS[i])) return i;
    }
    return -1;
}

function startNewGame() {
    inventoryItems = [];
    equipmentItems = {};
    gameState = {
        location: 'cordon',
        locationEnemy: null,
        locationAnomaly: null,
        locationNPC: null,
        locationItems: [],
        log: []
    };
    playerReputation = 0;
    playerRank = 0;
    companions = [];
    gameDay = 1;
    gameHour = 8;
    
    document.getElementById('charName').value = character.name;
    document.getElementById('charMoney').value = character.money;
    document.getElementById('charImg').src = character.img;
    
    const emptySlot = findFirstEmptySaveSlot();
    if (emptySlot !== -1) {
        saveGameToSlot(emptySlot);
        alert(`Игра сохранена в слот ${emptySlot + 1}`);
    } else {
        alert('Нет свободных слотов для сохранения!');
    }
    
    hideMainMenu();
    renderAll();
    generateLocationItems();
    lookAround();
    updateCharacterDisplay();
    updateTimeDisplay();
}

function saveGameToSlot(slotIndex) {
    const data = {
        inventory: inventoryItems.map(i => ({ ...i })),
        equipment: equipmentItems,
        saved: savedItems,
        savedMutants: savedMutants,
        savedAnomalies: savedAnomalies,
        savedNPCs: savedNPCs,
        savedFactions: savedFactions,
        companions: companions,
        playerReputation: playerReputation,
        playerRank: playerRank,
        playerFaction: playerFaction,
        character: character,
        gameState: gameState,
        gameDay: gameDay,
        gameHour: gameHour,
        locations: {}
    };
    for (let key in locations) {
        data.locations[key] = {
            name: locations[key].name,
            desc: locations[key].desc,
            descriptions: locations[key].descriptions,
            exits: locations[key].exits,
            possibleItems: locations[key].possibleItems,
            possibleMutants: locations[key].possibleMutants,
            possibleAnomalies: locations[key].possibleAnomalies,
            possibleNPCs: locations[key].possibleNPCs,
            enemyChance: locations[key].enemyChance,
            anomalyChance: locations[key].anomalyChance,
            background: locations[key].background
        };
    }
    localStorage.setItem(SAVE_KEYS[slotIndex], JSON.stringify(data));
    alert(`Сохранено в слот ${slotIndex + 1}`);
}

function loadGameFromSlot(slotIndex) {
    const data = JSON.parse(localStorage.getItem(SAVE_KEYS[slotIndex]));
    if (!data) {
        alert('Слот пуст');
        return;
    }
    applyLoadedData(data);
    hideMainMenu();
    renderAll();
    generateLocationItems();
    lookAround();
    updateCharacterDisplay();
    updateTimeDisplay();
}

function applyLoadedData(data) {
    if (data.inventory) inventoryItems = data.inventory.map(d => new Item(d));
    if (data.equipment) {
        equipmentItems = {};
        for (let slot in data.equipment) equipmentItems[slot] = new Item(data.equipment[slot]);
    }
    if (data.saved) savedItems = data.saved;
    if (!savedItems || savedItems.length === 0) createDefaultItems();
    if (data.savedMutants) savedMutants = data.savedMutants;
    if (!savedMutants || savedMutants.length === 0) createDefaultMutants();
    if (data.savedAnomalies) savedAnomalies = data.savedAnomalies;
    if (!savedAnomalies || savedAnomalies.length === 0) createDefaultAnomalies();
    if (data.savedNPCs) savedNPCs = data.savedNPCs;
    if (!savedNPCs || savedNPCs.length === 0) createDefaultNPCs();
    if (data.savedFactions) savedFactions = data.savedFactions;
    if (!savedFactions || savedFactions.length === 0) createDefaultFactions();
    if (data.companions) companions = data.companions;
    if (data.playerReputation !== undefined) playerReputation = data.playerReputation;
    if (data.playerRank !== undefined) playerRank = data.playerRank;
    if (data.playerFaction !== undefined) playerFaction = data.playerFaction;
    if (data.character) character = { ...character, ...data.character };
    if (data.gameState) gameState = data.gameState;
    if (data.gameDay !== undefined) gameDay = data.gameDay;
    if (data.gameHour !== undefined) gameHour = data.gameHour;
    if (data.locations) {
        for (let key in data.locations) {
            if (locations[key]) {
                locations[key].name = data.locations[key].name || locations[key].name;
                locations[key].desc = data.locations[key].desc || locations[key].desc;
                locations[key].descriptions = data.locations[key].descriptions || [];
                locations[key].exits = data.locations[key].exits || locations[key].exits;
                locations[key].possibleItems = data.locations[key].possibleItems || [];
                locations[key].possibleMutants = data.locations[key].possibleMutants || [];
                locations[key].possibleAnomalies = data.locations[key].possibleAnomalies || [];
                locations[key].possibleNPCs = data.locations[key].possibleNPCs || [];
                locations[key].enemyChance = data.locations[key].enemyChance || 30;
                locations[key].anomalyChance = data.locations[key].anomalyChance || 30;
                locations[key].background = data.locations[key].background || '';
            }
        }
    }
    document.getElementById('charName').value = character.name;
    document.getElementById('charMoney').value = character.money;
    document.getElementById('charImg').src = character.img;
    updateCharacterDisplay();
}

function deleteSaveSlot(slotIndex, event) {
    event.stopPropagation();
    if (confirm(`Удалить сохранение в слоте ${slotIndex + 1}?`)) {
        localStorage.removeItem(SAVE_KEYS[slotIndex]);
        renderSaveSlots();
    }
}

function renderSaveSlots() {
    const container = document.getElementById('saveSlotsList');
    container.innerHTML = '';
    SAVE_KEYS.forEach((key, index) => {
        const data = localStorage.getItem(key);
        let info = 'Пусто';
        if (data) {
            try {
                const parsed = JSON.parse(data);
                info = `${parsed.character?.name || 'Безымянный'}, день ${parsed.gameDay || 1}`;
            } catch (e) {
                info = 'Повреждено';
            }
        }
        const slotDiv = document.createElement('div');
        slotDiv.className = 'save-slot';
        slotDiv.onclick = () => loadGameFromSlot(index);
        slotDiv.innerHTML = `
            <span>Слот ${index + 1}: ${info}</span>
            ${data ? '<button onclick="deleteSaveSlot(' + index + ', event)">❌</button>' : ''}
        `;
        container.appendChild(slotDiv);
    });
}

// ========== КПК И ОТНОШЕНИЯ ==========
function getRelationDescription(value) {
    if (value <= -4000) return 'Полная вражда';
    if (value <= -2000) return 'Вражда';
    if (value <= -500) return 'Неприязнь';
    if (value < 500) return 'Нейтралитет';
    if (value < 2000) return 'Дружелюбие';
    if (value < 4000) return 'Союз';
    return 'Полный союз';
}

function updateCharacterDisplay() {
    document.getElementById('charGroupDisplay').innerText = playerFaction ? (savedFactions.find(f=>f.id===playerFaction)?.name || 'Неизвестно') : 'Одиночка';
    document.getElementById('charReputation').innerText = playerReputation;
    let rankIdx = Math.min(Math.floor(playerReputation/100), 3);
    let titles = ['Новичок','Опытный','Ветеран','Легенда'];
    document.getElementById('charRank').innerText = titles[rankIdx] + ` (${playerReputation} очков)`;
}

function openPDA() {
    let locDiv = document.getElementById('pdaLocationList');
    locDiv.innerHTML = '';
    for (let id in locations) {
        let loc = locations[id];
        let btn = document.createElement('button');
        btn.innerText = loc.name;
        btn.onclick = () => alert(loc.desc + (loc.descriptions?.length ? '\nВарианты: '+loc.descriptions.join(', ') : ''));
        locDiv.appendChild(btn);
    }
    let facDiv = document.getElementById('pdaFactionList');
    facDiv.innerHTML = '';
    savedFactions.forEach(f => {
        let relText = '';
        if (playerFaction && f.id !== playerFaction) {
            const playerFactionObj = savedFactions.find(f => f.id === playerFaction);
            if (playerFactionObj && playerFactionObj.relations && playerFactionObj.relations[f.id] !== undefined) {
                const value = playerFactionObj.relations[f.id];
                relText = `Отношение к вам: ${value} (${getRelationDescription(value)})`;
            }
        }
        facDiv.innerHTML += `<p><b>${f.name}</b> — ${relText}<br>Локации: ${(f.locations||[]).map(l=>locations[l]?.name).join(', ')}</p>`;
    });
    document.getElementById('pdaWindow').style.display = 'flex';
}

function closePDA() { document.getElementById('pdaWindow').style.display = 'none'; }

// ========== NPC ДИАЛОГИ И ТОРГОВЛЯ (заглушки для краткости) ==========
function startNPCDialog(npc) {
    alert(`Диалог с ${npc.name} (заглушка)`);
}

function openTradeWindow() { alert('Торговля (заглушка)'); }
function closeTradeWindow() {}
function performTrade() {}

// ========== ЭКСПОРТ/ИМПОРТ (заглушки) ==========
function exportData() { alert('Экспорт игры (заглушка)'); }
function importData(e) { alert('Импорт игры (заглушка)'); }
function exportTemplates() { alert('Экспорт шаблонов (заглушка)'); }
function importTemplates(event) { alert('Импорт шаблонов (заглушка)'); }

// ========== ИНИЦИАЛИЗАЦИЯ ==========
window.onload = function() {
    loadFromLocal();
    showMainMenu();
    renderAll();
};

// ========== ЭКСПОРТ ФУНКЦИЙ В ГЛОБАЛЬНУЮ ОБЛАСТЬ ==========
window.addToInventory = addToInventory;
window.openLibrary = openLibrary;
window.closeLibrary = closeLibrary;
window.createNewLibraryItem = createNewLibraryItem;
window.editLibraryItem = editLibraryItem;
window.deleteLibraryItem = deleteLibraryItem;
window.openUniversalEditor = openUniversalEditor;
window.closeUniversalEditor = closeUniversalEditor;
window.saveUniversalEditor = saveUniversalEditor;
window.openPDA = openPDA;
window.closePDA = closePDA;
window.exportData = exportData;
window.importData = importData;
window.exportTemplates = exportTemplates;
window.importTemplates = importTemplates;
window.lookAround = lookAround;
window.move = move;
window.attackSlot = attackSlot;
window.attackMelee = attackMelee;
window.showMutantInfo = showMutantInfo;
window.closeMutantInfo = closeMutantInfo;
window.anomalyAction = anomalyAction;
window.closeAnomalyInfo = closeAnomalyInfo;
window.pickupItems = pickupItems;
window.showMainMenu = showMainMenu;
window.hideMainMenu = hideMainMenu;
window.showNewGameMenu = showNewGameMenu;
window.showLoadGameMenu = showLoadGameMenu;
window.showSettingsMenu = showSettingsMenu;
window.backToMainMenu = backToMainMenu;
window.exitGame = exitGame;
window.createNewCharacter = createNewCharacter;
window.startNewGame = startNewGame;
window.saveGameToSlot = saveGameToSlot;
window.loadGameFromSlot = loadGameFromSlot;
window.deleteSaveSlot = deleteSaveSlot;