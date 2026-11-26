async function loadData() {
    try {
        const response = await fetch('https://example.com') // waits for fulfill
        const data = await response.json();
        console.log(data);
    } catch (error) {
        console.error('Something failed', error); // handles rejection
    }
}