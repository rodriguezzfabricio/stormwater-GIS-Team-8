import {
    getUser,
    onUserChange,
    stormwaterAdminClient
} from './inspection-backend.mjs';

let revision = 0;

async function checkAdmin() {
    const request = ++revision;

    const links = document.querySelectorAll(
        'a[href="admin.html"], a[href="./admin.html"]'
    );

    links.forEach(link => link.hidden = true);

    try {
        const client = stormwaterAdminClient();
        const user = await getUser();

        if (!client || !user) {
            console.warn("[Admin] Client or user unavailable");
            return;
        }

        console.log("[Admin] Signed in as:", user.email);

        const { data, error } = await client.rpc(
            'is_stormwater_admin'
        );

        console.log("[Admin] Authorization result:", {
            data,
            error
        });

        if (error) {
            console.error("[Admin] RPC failed:", error);
            return;
        }

        if (request !== revision) return;

        const isAdmin = data === true;

        links.forEach(link => {
            link.hidden = !isAdmin;
        });

        console.log("[Admin] Access granted:", isAdmin);
        console.log("[Admin] Navigation links:", links.length);

    } catch (error) {
        console.error("[Admin] Verification failed:", error);
    }
}

onUserChange(checkAdmin);
window.addEventListener('focus', checkAdmin);
checkAdmin();
