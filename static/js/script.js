// Get User Location

function getLocation() {

    if (navigator.geolocation) {

        navigator.geolocation.getCurrentPosition(showPosition, showError);

    } else {

        alert("Geolocation is not supported by this browser.");

    }
}

function showPosition(position) {

    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;

    window.location.href = `/weather?lat=${latitude}&lon=${longitude}`;

}

function showError(error) {

    alert("Location permission denied.");

}