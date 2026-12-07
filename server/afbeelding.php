<?php
// Levert de plaatjes van de e-mailhandtekening uit met de opdracht aan
// mailprogramma's om ze NIET te onthouden. Zo ziet iedereen elke dag het
// plaatje van vandaag (Outlook toonde anders dagenlang een oude versie).
//
// Installatie: zet dit ene bestand op de Park-server, bijvoorbeeld als
// https://handtekening.hetparkinrotterdam.nl/afbeelding.php
// Gebruik:     afbeelding.php?b=handtekening-mail
//
// Het script maakt zelf niets: het haalt het plaatje op bij de bron (GitHub
// Pages), bewaart het een paar minuten op de server en geeft het door.
// Is de bron even onbereikbaar, dan gaat de laatst bekende versie mee.

const BRON = 'https://bennolambooy.github.io/Park/';  // na verhuizing aanpassen
const TOEGESTAAN = ['handtekening-mail', 'woordbeeld-groen', 'woordbeeld-seizoen'];
const VERS_SECONDEN = 300;

$naam = $_GET['b'] ?? 'handtekening-mail';
if (!in_array($naam, TOEGESTAAN, true)) {
    http_response_code(404);
    exit;
}

$map = sys_get_temp_dir() . '/park-handtekening';
if (!is_dir($map)) @mkdir($map, 0700, true);
$kopie = $map . '/' . $naam . '.png';

$verouderd = !is_file($kopie) || (time() - filemtime($kopie)) > VERS_SECONDEN;
if ($verouderd) {
    $context = stream_context_create(['http' => ['timeout' => 5, 'follow_location' => 1]]);
    $png = @file_get_contents(BRON . $naam . '.png', false, $context);
    // Alleen een echt PNG-bestand vervangt de bewaarde kopie.
    if ($png !== false && strncmp($png, "\x89PNG\r\n\x1a\n", 8) === 0) {
        $tijdelijk = $kopie . '.' . getmypid();
        if (@file_put_contents($tijdelijk, $png) !== false) @rename($tijdelijk, $kopie);
    } elseif (is_file($kopie)) {
        @touch($kopie, time() - VERS_SECONDEN + 60);  // over een minuut opnieuw proberen
    }
}

if (!is_file($kopie)) {
    // Nog nooit opgehaald en de bron is onbereikbaar: stuur door naar de bron.
    header('Location: ' . BRON . $naam . '.png', true, 302);
    exit;
}

header('Content-Type: image/png');
header('Content-Length: ' . filesize($kopie));
header('Cache-Control: no-store, no-cache, max-age=0, must-revalidate');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
readfile($kopie);
