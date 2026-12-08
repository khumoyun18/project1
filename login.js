
(() => {
    const sessionKey = "isLoggedIn";
    const demoLogin = "admin1234";
    const authLinks = document.querySelectorAll("[data-auth-link]");

    function isLoggedIn() {
        try {
            return localStorage.getItem(sessionKey) === "true";
        } catch {
            return false;
        }
    }

    function updateAuthLinks() {
        const label = isLoggedIn() ? "Chiqish" : "Kirish";
        authLinks.forEach((link) => { link.textContent = label; });
    }

    if (authLinks.length) {
        updateAuthLinks();
        window.addEventListener("pageshow", updateAuthLinks);
        window.addEventListener("storage", updateAuthLinks);
        authLinks.forEach((link) => {
            link.addEventListener("click", () => {
                if (isLoggedIn()) {
                    localStorage.removeItem(sessionKey);
                    updateAuthLinks();
                }
            });
        });
    }

    const form = document.getElementById("auth-form");
    if (!form) return;

    const title = document.getElementById("auth-title");
    const loginTab = document.getElementById("login-tab");
    const registerTab = document.getElementById("register-tab");
    const username = document.getElementById("username");
    const password = document.getElementById("password");
    const passwordHint = document.getElementById("password-hint");
    const confirmField = document.getElementById("confirm-field");
    const confirmPassword = document.getElementById("confirm-password");
    const togglePassword = document.getElementById("toggle-password");
    const message = document.getElementById("auth-message");
    const submit = document.getElementById("auth-submit");

    function accessDemoAccounts(login, newAccount) {
        return new Promise((resolve, reject) => {
            const openRequest = indexedDB.open("nbu-demo", 1);
            openRequest.onupgradeneeded = () => {
                openRequest.result.createObjectStore("accounts", { keyPath: "login" });
            };
            openRequest.onerror = () => reject(openRequest.error);
            openRequest.onsuccess = () => {
                const database = openRequest.result;
                const transaction = database.transaction("accounts", newAccount ? "readwrite" : "readonly");
                const accounts = transaction.objectStore("accounts");
                const request = newAccount ? accounts.add(newAccount) : accounts.get(login);

                transaction.oncomplete = () => resolve(request.result);
                transaction.onabort = () => reject(request.error ?? transaction.error);
                database.close();
            };
        });
    }

    async function derivePassword(value, salt) {
        const bytes = new TextEncoder().encode(value);
        const key = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, ["deriveBits"]);
        const bits = await crypto.subtle.deriveBits(
            { name: "PBKDF2", hash: "SHA-256", salt, iterations: 300000 }, key, 256
        );
        return btoa(String.fromCharCode(...new Uint8Array(bits)));
    }

    function clearMessage() {
        message.textContent = "";
        form.querySelectorAll("[aria-invalid]").forEach((input) => {
            input.removeAttribute("aria-invalid");
            input.removeAttribute("aria-errormessage");
        });
    }

    function showError(text, input) {
        message.textContent = text;
        if (input) {
            input.setAttribute("aria-invalid", "true");
            input.setAttribute("aria-errormessage", "auth-message");
            input.focus();
        }
    }

    function setPasswordVisibility(visible) {
        password.type = visible ? "text" : "password";
        confirmPassword.type = password.type;
        togglePassword.textContent = visible ? "Yashirish" : "Ko‘rsatish";
    }

    function updateMode() {
        const registering = window.location.hash === "#register";
        const label = registering ? "Ro‘yxatdan o‘tish" : "Kirish";
        title.textContent = label;
        submit.textContent = label;
        document.title = label + " | Sinov hisobi";
        loginTab.removeAttribute("aria-current");
        registerTab.removeAttribute("aria-current");
        (registering ? registerTab : loginTab).setAttribute("aria-current", "true");
        confirmField.hidden = !registering;
        confirmPassword.disabled = !registering;
        confirmPassword.required = registering;
        confirmPassword.value = "";
        password.value = "";
        password.autocomplete = registering ? "new-password" : "current-password";
        passwordHint.hidden = !registering;
        if (registering) {
            password.setAttribute("aria-describedby", passwordHint.id);
        } else {
            password.removeAttribute("aria-describedby");
        }
        setPasswordVisibility(false);
        clearMessage();
    }

    form.addEventListener("input", clearMessage);
    togglePassword.addEventListener("click", () => setPasswordVisibility(password.type === "password"));
    window.addEventListener("hashchange", updateMode);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (submit.disabled) return;

        clearMessage();
        const registering = confirmPassword.required;
        const login = username.value.trim().toLowerCase();
        const value = password.value;

        if (login.length < 4 || login.length > 32) {
            showError("Login 4 dan 32 tagacha belgidan iborat bo‘lishi kerak.", username);
            return;
        }
        if (value.length < 8 || value.length > 128) {
            showError("Parol 8 dan 128 tagacha belgidan iborat bo‘lishi kerak.", password);
            return;
        }
        if (registering && value !== confirmPassword.value) {
            showError("Parollar mos kelmadi.", confirmPassword);
            return;
        }
        if (registering && login === demoLogin) {
            showError("Bu login band. Boshqa login tanlang.", username);
            return;
        }
        if (login !== demoLogin && !globalThis.crypto?.subtle) {
            showError("Sinov hisobidan foydalanish uchun saytni HTTPS yoki localhost orqali oching.");
            return;
        }

        submit.disabled = true;
        try {
            if (registering) {
                const salt = crypto.getRandomValues(new Uint8Array(16));
                const verifier = await derivePassword(value, salt);
                await accessDemoAccounts(login, { login, salt, verifier });
            } else {
                const account = login === demoLogin ? null : await accessDemoAccounts(login);
                const passwordMatches = login === demoLogin
                    ? value === demoLogin
                    : account && account.verifier === await derivePassword(value, account.salt);
                if (!passwordMatches) {
                    showError("Login yoki parol noto‘g‘ri.", password);
                    return;
                }
            }

            localStorage.setItem(sessionKey, "true");
            window.location.replace("./index.html");
        } catch (error) {
            if (error?.name === "ConstraintError") {
                showError("Bu login band. Boshqa login tanlang.", username);
            } else {
                showError("Hisobni ochib bo‘lmadi. Sahifani yangilab, yana urinib ko‘ring.");
            }
        } finally {
            submit.disabled = false;
        }
    });

    updateMode();
    submit.disabled = false;
})();
