const SUPABASE_URL = "https://hvukvomdpkvzwgdludgd.supabase.co";
const SUPABASE_KEY = "sb_publishable_cuLYkdWpSwiVMDmjGHeLFw_oWoaaNN-";

let currentRoomId = null;
let roomChannel = null;

let currentModeIndex = 0;
let selectedModeIndex = 0;

let supabaseClient;

let message;
let lobby;
let lobbyCode;
let playerList;
let lobbyMessage;


// UYGULAMAYI BAŞLAT

function startApp() {

    message = document.getElementById("message");
    lobby = document.getElementById("lobby");
    lobbyCode = document.getElementById("lobbyCode");
    playerList = document.getElementById("playerList");
    lobbyMessage = document.getElementById("lobbyMessage");

    if (!window.supabase) {
        console.error("Supabase kütüphanesi yüklenemedi!");
        return;
    }

    supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
    );

    initialize();

    setupButtons();

    showGameMode();

}


// BAŞLANGIÇ MESAJI

function showMessage(text) {

    if (message) {
        message.textContent = text;
    }

}


// ANONİM GİRİŞ

async function initialize() {

    try {

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            showMessage("Bağlantı hatası: " + error.message);
            return false;
        }

        if (!data.session) {

            const { error: loginError } =
                await supabaseClient.auth.signInAnonymously();

            if (loginError) {
                showMessage("Giriş hatası: " + loginError.message);
                return false;
            }

        }

        console.log("Kanksapp bağlantısı hazır!");

        return true;

    } catch (error) {

        console.error(error);
        showMessage("Bağlantı hatası: " + error.message);

        return false;

    }

}


// HTML BUTON KONTROLÜ

function addButtonListener(id, callback) {

    const button = document.getElementById(id);

    if (!button) {
        console.error("HTML elemanı bulunamadı: " + id);
        return;
    }

    button.addEventListener("click", callback);

}


// OYUNCU BİLGİLERİ

function getPlayerInfo() {

    const usernameInput = document.getElementById("username");
    const realNameInput = document.getElementById("realName");

    if (!usernameInput || !realNameInput) {
        showMessage("Oyuncu giriş alanları bulunamadı!");
        return null;
    }

    const username = usernameInput.value.trim();
    const realName = realNameInput.value.trim();

    if (username.length < 2 || realName.length < 2) {

        showMessage(
            "Kullanıcı adı ve gerçek ad en az 2 karakter olmalı!"
        );

        return null;

    }

    return {
        username,
        realName
    };

}


// LOBİYİ AÇ

async function openLobby(roomData) {

    currentRoomId = roomData.room_id;

    const mainMenu = document.getElementById("mainMenu");

    if (mainMenu) {
        mainMenu.style.display = "none";
    }

    if (lobby) {
        lobby.style.display = "grid";
    }

    if (lobbyCode) {
        lobbyCode.textContent = roomData.room_code;
    }

    if (lobbyMessage) {
        lobbyMessage.textContent = "Lobiye hoş geldin!";
    }

    await loadPlayers();

    listenToPlayers();

}


// OYUNCULARI YÜKLE

async function loadPlayers() {

    const { data, error } = await supabaseClient
        .from("players")
        .select("username, is_host")
        .eq("room_id", currentRoomId)
        .order("joined_at", { ascending: true });

    if (error) {

        if (lobbyMessage) {
            lobbyMessage.textContent =
                "Oyuncular yüklenemedi: " + error.message;
        }

        console.error(error);

        return;

    }

    if (!playerList) {
        console.error("Oyuncu listesi bulunamadı!");
        return;
    }

    playerList.innerHTML = "";

    data.forEach(player => {

        const card = document.createElement("div");

        card.className = "player-card";


        // EV SAHİBİ TAÇ İŞARETİ

        if (player.is_host) {

            const crown = document.createElement("div");

            crown.className = "player-crown";

            crown.textContent = "👑";

            card.appendChild(crown);

        }


        // GEÇİCİ PROFİL

        const avatar = document.createElement("div");

        avatar.className = "player-avatar";

        avatar.textContent =
            player.username.charAt(0).toUpperCase();


        // KULLANICI ADI

        const username = document.createElement("div");

        username.className = "player-username";

        username.textContent = player.username;


        card.appendChild(avatar);

        card.appendChild(username);

        playerList.appendChild(card);

    });

}


// CANLI OYUNCU TAKİBİ

function listenToPlayers() {

    if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
    }

    roomChannel = supabaseClient
        .channel("players-" + currentRoomId)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "players",
                filter: "room_id=eq." + currentRoomId
            },
            () => loadPlayers()
        )
        .subscribe();

}


// PARTİ OLUŞTUR

async function createRoom() {

    const player = getPlayerInfo();

    if (!player) return;

    const button = document.getElementById("createRoom");

    if (button) {
        button.disabled = true;
    }

    showMessage("Bağlantı kontrol ediliyor...");

    try {

        const initialized = await initialize();

        if (!initialized) {
            throw new Error("Sunucu bağlantısı kurulamadı.");
        }

        showMessage("Partin oluşturuluyor...");

        const { data, error } = await supabaseClient.rpc(
            "create_room",
            {
                p_username: player.username,
                p_real_name: player.realName
            }
        );

        if (error) throw error;

        await openLobby(data);

    } catch (error) {

        showMessage("Hata: " + error.message);

        console.error(error);

    } finally {

        if (button) {
            button.disabled = false;
        }

    }

}


// PARTİYE KATIL

async function joinRoom() {

    const player = getPlayerInfo();

    if (!player) return;

    const roomCodeInput = document.getElementById("roomCode");

    if (!roomCodeInput) {
        showMessage("Parti kodu alanı bulunamadı!");
        return;
    }

    const roomCode = roomCodeInput.value.trim();

    if (!roomCode) {

        showMessage("Parti kodunu girmelisin!");

        return;

    }

    const button = document.getElementById("joinRoom");

    if (button) {
        button.disabled = true;
    }

    showMessage("Bağlantı kontrol ediliyor...");

    try {

        const initialized = await initialize();

        if (!initialized) {
            throw new Error("Sunucu bağlantısı kurulamadı.");
        }

        showMessage("Partiye katılınıyor...");

        const { data, error } = await supabaseClient.rpc(
            "join_room",
            {
                p_room_code: roomCode.toUpperCase(),
                p_username: player.username,
                p_real_name: player.realName
            }
        );

        if (error) throw error;

        await openLobby(data);

    } catch (error) {

        showMessage("Hata: " + error.message);

        console.error(error);

    } finally {

        if (button) {
            button.disabled = false;
        }

    }

}


// OYUN MODLARI

const gameModes = [

    {
        name: "Yarışma",
        description:
            "Arkadaşların hakkında yaratıcı cevaplar hazırla ve diğer oyuncuların cevaplarını puanla."
    },

    {
        name: "Bilmece",
        description:
            "Arkadaşların hakkında hazırlanan bilmeceleri çöz ve doğru tahminler yap."
    },

    {
        name: "Komplo",
        description:
            "Yazılar ve çizimler elden ele geçsin. Bakalım başlangıçtaki fikir nasıl değişecek!"
    }

];


// OYUN MODUNU GÖSTER

function showGameMode() {

    const modeName = document.getElementById("modeName");

    const modeDescription =
        document.getElementById("modeDescription");

    if (modeName) {
        modeName.textContent =
            gameModes[currentModeIndex].name;
    }

    if (modeDescription) {
        modeDescription.textContent =
            gameModes[currentModeIndex].description;
    }

}


// MODLAR ARASINDA GEÇİŞ

function previousMode() {

    currentModeIndex =
        (currentModeIndex - 1 + gameModes.length) %
        gameModes.length;

    showGameMode();

}


function nextMode() {

    currentModeIndex =
        (currentModeIndex + 1) % gameModes.length;

    showGameMode();

}


// MOD SEÇİMİ

function selectMode() {

    selectedModeIndex = currentModeIndex;

    if (lobbyMessage) {

        lobbyMessage.textContent =
            gameModes[selectedModeIndex].name +
            " modu seçildi!";

    }

}


// OYUNU BAŞLAT

function startGame() {

    if (lobbyMessage) {

        lobbyMessage.textContent =
            "Seçilen mod: " +
            gameModes[selectedModeIndex].name +
            ". Oyun başlatma sistemi henüz hazırlanmadı.";

    }

}


// BUTONLARI BAĞLA

function setupButtons() {

    addButtonListener("createRoom", createRoom);

    addButtonListener("joinRoom", joinRoom);

    addButtonListener("modeUp", previousMode);

    addButtonListener("modeDown", nextMode);

    addButtonListener("selectMode", selectMode);

    addButtonListener("startGame", startGame);

}


// SAYFA YÜKLENDİĞİNDE BAŞLAT

if (document.readyState === "loading") {

    document.addEventListener("DOMContentLoaded", startApp);

} else {

    startApp();

}