# Sceny: odgałęzienie roleplayu

Scena to krótki roleplay, który odgałęzia się od innego czatu, zwykle czatu Conversation. Przydaje się na retrospekcję, randkę albo walkę, bez utraty głównego wątku.

Każda scena to osobny czat Roleplay z własnym tłem, postaciami i wiadomością otwierającą. Dopóki scena jest otwarta, w pierwotnym czacie Conversation widnieje karta z napisem **A scene is in progress** (trwa scena) i przyciskiem **Go to scene** (przejście do sceny).

W czasie trwania sceny jej postacie nie odpowiadają w czacie Conversation, a komunikat informuje, że są w aktywnej scenie. Żeby mimo to mogły ci tam odpowiadać, włącz na karcie przełącznik **Allow replies here** (zezwolenie na odpowiedzi tutaj). Domyślnie jest wyłączony. Po jego włączeniu postacie ze sceny odpowiadają, gdy do nich piszesz, ale nadal nie piszą z własnej inicjatywy.

## Rozpocznij scenę

Zanim zaczniesz: otwórz czat Conversation, w którym jest już trochę wiadomości. Zobacz [Tryb Conversation: pierwsze kroki](../conversation/getting-started.md).

1. W polu wiadomości wpisz `/scene` i krótki opis. `/rp` działa tak samo. Na przykład: `/scene we sneak into the old library at midnight`
2. Naciśnij <kbd>Enter</kbd>. Otwiera się okno **Scene prompt setup** (konfiguracja promptu sceny).
3. Jeśli widzisz **Scene persona** (persona sceny), wybierz, w kogo się wcielasz. **Use the conversation persona** (użycie persony z czatu Conversation) zachowuje personę z czatu Conversation.
4. Jeśli widzisz **Scene characters** (postacie sceny), zostaw włączone **Let the scene planner choose characters** (wybór postaci przez planistę sceny), żeby Marinara wybrała je sama. Możesz też to wyłączyć i wybrać co najmniej jedną postać.
5. Wybierz **Prompt preset** (preset promptu). Zostaw **None** (brak), żeby użyć presetu z twojego domyślnego [profilu ustawień](../chats/settings-profiles.md#choosing-the-default-profile) Roleplay. Marinara zapamiętuje ten wybór dla kolejnej sceny.
6. W sekcji **POV** wybierz sposób narracji: **First person**, **Second person** albo **Third person**.
7. W sekcji **Tense** wybierz **Past**, **Present** albo **Future**.
8. Opcjonalnie: wpisz uwagi w polu **Extra instructions** (dodatkowe wskazówki), żeby pokierować sceną.
9. Kliknij **Plan scene** (zaplanowanie sceny).

Scena otwiera się jako nowy czat Roleplay na liście czatów, z wiadomością otwierającą, która przedstawia sytuację. Kliknij **Cancel** (anuluj) w oknie konfiguracji, żeby przerwać bez tworzenia sceny.

Sama komenda `/scene` też działa, gdy czat Conversation ma już dość historii. Jeśli w czacie Conversation nie ma jeszcze żadnych wiadomości, Marinara prosi o dopisanie opisu albo o wcześniejszą rozmowę.

Postać też może zaproponować scenę. Obok jej odpowiedzi pojawia się zaproszenie **Set up scene** (przygotuj scenę). Kliknij je, żeby otworzyć **Scene prompt setup**, a potem kontynuuj od kroku 3. **Cancel** zamyka konfigurację, a zaproszenie pozostaje dostępne, nawet po odświeżeniu strony.

Jak zaczyna się scena:

- Przejmuje ustawienia z twojego domyślnego profilu ustawień Roleplay, tak jak każdy nowy czat Roleplay. [Profil ustawień](../chats/settings-profiles.md) to zapisany zestaw ustawień czatu.
- Marinara najpierw dodaje maksymalnie dwie wiadomości narratora: krótką notatkę o tym, jak rozegrać scenę, a potem jej opis. Jeśli plan sceny nie ma notatki albo opisu, odpowiadająca im wiadomość jest pomijana.
- Przy jednej postaci wiadomość otwierająca jest napisana jej głosem, a wypowiadane słowa są ujęte w podwójne cudzysłowy, chyba że twoje instrukcje pisania określają inny styl.
- W scenie grupowej początek jest zgodny z trybem grupy w profilu. Domyślny jest tryb **Merged (narrator)** (odpowiedź scalona z narracją): jedna odpowiedź mówi głosem każdej postaci. W trybie **Individual** (osobno) wiadomość otwierającą pisze postać rozpoczynająca scenę. Zobacz [Czaty grupowe](../chats/group-chats.md#choose-who-speaks).

## Użyj paska sceny

Przyciski na pasku nad polem wiadomości pozwalają sterować sceną. To, które przyciski są widoczne, zależy od tego, czy scena rozpoczęła się z czatu Conversation.

| Przycisk | Co robi |
| --- | --- |
| **Back to conversation** (powrót do czatu Conversation) | Przenosi z powrotem do czatu Conversation, z którego wyszła scena. Scena zostaje otwarta. Widoczny tylko wtedy, gdy scena rozpoczęła się z czatu Conversation. |
| **End scene** (zakończenie sceny) | Zapisuje podsumowanie i kończy scenę. Najpierw otwiera okno **End scene**. |
| **Discard** (odrzucenie) | Usuwa scenę i niczego nie zapisuje. Kliknij **Discard scene** (odrzuć scenę), żeby potwierdzić. |
| **Convert** (przekształcenie) | Zamienia scenę w osobny, samodzielny czat Roleplay. Opis niżej. |

Żeby zakończyć scenę, kliknij **End scene** w oknie **End scene**. Przycisk pokazuje **Saving...**, gdy Marinara zapisuje krótkie podsumowanie w czacie Conversation jako wspomnienie, a potem przenosi cię tam z powrotem. **Cancel** zostawia scenę otwartą. **Discard** niczego nie zachowuje. Zakończenie i odrzucenie sceny usuwają ją z twojego czatu Conversation.

## Zmień sposób pisania podsumowania sceny

Podsumowanie powstaje według promptu **Scene summary prompt** (prompt podsumowania sceny), czyli instrukcji wysyłanych do modelu po wiadomościach sceny. Domyślnie prosi on o żywe, ale zwięzłe podsumowanie liczące najwyżej 200 słów. Te ustawienia dotyczą każdej sceny i są niezależne od promptów **Chat summary** (podsumowanie czatu) w trybie Roleplay. Zobacz [Memory recall i podsumowania czatu](../agents/memory.md#chat-summary-roleplay).

1. Na pasku sceny kliknij **End scene**.
2. Kliknij **Save as template** (zapisanie jako szablon), wpisz nazwę, a potem kliknij **Save as template** w oknie, które się otworzy. Wbudowanego promptu domyślnego nie da się zmienić, więc edytujesz własną kopię.
3. Edytuj tekst pod nagłówkiem **Scene summary prompt**. Zmiany zapisują się, gdy klikniesz poza polem.
4. Wpisz liczbę w polu **Maximum words** (maksymalna liczba słów). `{{maxWords}}` w instrukcjach zostaje zastąpione tą liczbą.
5. Kliknij **End scene**, żeby od razu utworzyć podsumowanie, albo **Cancel**. W obu przypadkach twoje ustawienia pozostają zapisane.

Żeby przełączyć prompt, wybierz zapisany szablon albo **Built-in default** (wbudowany domyślny) z listy rozwijanej obok nagłówka **Scene summary prompt**. **Delete template** (usunięcie szablonu) usuwa wybrany szablon. **Restore defaults** (przywrócenie wartości domyślnych) przywraca wbudowany prompt domyślny i limit 200 słów, a twoje szablony zachowuje.

## Sklonuj scenę od wybranej wiadomości

Aby skopiować scenę do wybranej wiadomości i ciągnąć ją osobno, a pierwotną scenę zostawić otwartą:

1. Najedź kursorem na wiadomość, od której chcesz utworzyć gałąź.
2. Kliknij jej akcję **Clone from here** (klonowanie od tego miejsca).

Marinara tworzy nowy, samodzielny czat Roleplay z wiadomościami do tej wiadomości włącznie, pokazuje potwierdzenie i otwiera nowy czat.

## Przekształć scenę w czat Roleplay

Użyj **Convert**, kiedy scena rozrosła się w historię, którą chcesz zachować jako zwykły czat Roleplay.

1. Kliknij **Convert** na pasku sceny.
2. Przeczytaj pytanie **Convert this scene into a standalone roleplay?** Przekształcenie tworzy ze sceny nowy czat Roleplay i odłącza pierwotną scenę od jej czatu Conversation. Do czatu nie trafia z powrotem ani podsumowanie sceny, ani wspomnienie postaci.
3. Kliknij **Convert** albo **Cancel**, żeby niczego nie zmieniać.

Klonowanie zostawia pierwotną scenę otwartą. Przekształcenie – nie.

## Kategoria treści sceny

Gdy Marinara planuje scenę, przypisuje jej kategorię **SFW** albo **NSFW** na podstawie jej tematu, a zasady dotyczące treści sceny wynikają z tej kategorii. Scena rozpoczęta z czatu w trybie Game mode kieruje się zamiast tego ustawieniami gry: kategorią treści, wytycznymi kategorii treści, poziomem przemocy, stylem historii i granicami treści. Zobacz [Styl historii, przemoc i granice treści](../game/story-settings.md#story-style-violence-and-content-boundaries).

## Sceny i połączone czaty

Scena jest samodzielna. Nie pobiera kontekstu z połączonego czatu Conversation, nawet jeśli czat nadrzędny to robi, i ignoruje krótkie wskazówki, które połączony czat Conversation może wysyłać do powiązanego czatu Roleplay. Jeśli zależy ci na stałym, dwustronnym połączeniu między czatem Conversation a roleplayem, użyj połączonego czatu. Zobacz [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md).

## Powiązane przewodniki

- [Tryb Roleplay: pierwsze kroki](getting-started.md)
- [Gałęzie czatu](../chats/branches.md)
- [Łączenie czatu Conversation z czatem Roleplay lub Game](../chats/connected-chats.md)
