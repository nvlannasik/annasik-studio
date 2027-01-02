# User guide

The app starts in Indonesian. To follow this guide, choose **English** at the bottom left, under **Bahasa (Language)**. The app remembers it.

- [Safety](#safety)
- [The screen](#the-screen)
- [First cut](#first-cut)
- [Design](#design)
- [Material and layout](#material-and-layout)
- [Several colors of heat transfer vinyl](#several-colors-of-heat-transfer-vinyl)
- [See it on a shirt](#see-it-on-a-shirt)
- [Print and cut](#print-and-cut)
- [Transfer paper](#transfer-paper)
- [Cards](#cards)
- [Blade, speed, and size](#blade-speed-and-size)
- [Files and shortcuts](#files-and-shortcuts)
- [Troubleshooting](#troubleshooting)

## Safety

- In an emergency, press **Offline/Pause** on the machine or switch off its power. **Cancel** in the app is slower: the machine still finishes what it has already received, usually a few seconds.
- After stopping halfway, reset the machine and connect again. The app cannot know where the head is.
- The machine does not report its position. What the app shows is counted. Do not push the head by hand while connected.
- Try new material, a new blade, or new settings on scrap first.
- Use sticker material with a backing sheet, or a cutting mat. Plain paper gets caught by the blade.

## The screen

| Place | What is there |
|---|---|
| Top | **New**, **Open**, **Save**, undo and redo, the views **Material**, **3D machine**, **Shirt**, and **Card**, and **Connect machine**. **New** asks whether you want a design to cut or a [card](#cards) to print |
| Left | **Add picture** (also for SVG), **Add text**, **Add shape**, and the list of objects |
| Middle | The material as seen from the front of the machine. Zero is at the right front corner |
| Right | Settings in three tabs: **Objects**, **Material**, **Machine** |
| Bottom right | Length and time of the cut, and **Cut now** |

To zoom, pinch on the trackpad, or scroll while you hold Cmd (Ctrl on Windows). All views but the 3D one also have buttons for it. Once zoomed in, scroll to move the view up, down, left, and right. This works the same in the **Material**, **3D machine**, and **Card** views and while you edit a traced drawing.

Magenta lines are cut. **Unit** at the bottom left switches between cm and mm. Fields that you type numbers in use the decimal sign of your browser, which can differ from the rest of the app. A question mark next to a heading explains that part.

## First cut

1. Load the material and put the pinch rollers down. The **3D machine** view shows where they should go.
2. Click **Connect machine** and choose `STM32 USB DEVICE`.
3. Move the head with the arrows to the right front corner of the material. **Step size** sets how far each step goes. The blade is always up here.
4. Click **Start cutting from here**.
5. Click **Test letter F**. It cuts a letter of 2 × 3 cm. Check the depth of the cut.
6. Add your design and set its size.
7. Click **Trace border**. The raised blade follows the border of the design, so you see whether it fits.
8. Click **Cut now**.

### While it cuts

The panel below the material shows how far the cut is and about how long it still takes. Lines that are already cut are strong, the rest is pale. The machine does not report its position, so all of this is calculated from **Time for one side of 15 cm** in the **Machine** tab. The design and the settings are locked until the cut ends.

### If the material gets stuck

1. Press **Offline/Pause** on the machine. This is the fastest way to stop.
2. Click **Cancel** in the app. It sends nothing more and tells the machine to lift the blade. A machine that is paused does not take that command, so the blade may still be down.
3. Take the material out. If the blade is still in it, switch the machine off first.
4. Press **Reset** on the machine and load the material again.
5. Click **Connect again** and set the start of the cut again.

### The Origin button

If you press Origin on the machine itself, click **I pressed Origin on the machine** so that the app counts from there.

## Design

### Objects

Drag an object to move it, a corner to resize it. Move the pointer just outside a corner until it becomes a curved arrow, then drag to turn. Hold Shift for steps of 15°.

Shift + click, or a box dragged over an empty area, selects several objects. They can be aligned to each other, or grouped with **Group**. The eye icon hides an object: it is then neither printed nor cut.

### Pictures

SVG files are cut along their own lines. **Outer edge only** cuts just around the whole drawing.

PNG, JPG, and WebP files are traced:

| Setting | Meaning |
|---|---|
| **What to cut** | The part that is not transparent, everything but the background color, or the dark part |
| **Sensitivity** | How much counts as part of the picture. Raise it when something is missing |
| **Outline** | How far around the picture the blade cuts |
| **Leave out specks below** | Specks smaller than this are not cut |

**Colors in the picture**, in the **Objects** tab, lists up to eight main colors of an SVG or an image. Click one to pick another color for it. The arrow beside a changed color restores it. This works for the preview, the print, the color layers, and the shirt. The cut lines and the file itself do not change. For an SVG, **Original SVG colors** must be on.

In a gradient, change the colors at both ends. An SVG with changed colors is printed from pixels instead of lines, 2000 along its longest side. That is about 170 dpi at 30 cm.

### Trace a photo

For a customer who has only a photo of the old sticker, or a drawing on paper. It becomes a drawing in lines and colors: sharp at any size, straight, and without shadows.

![An invented sign, seen aslant, with a frame around it that the app will make straight](images/trace.png)

1. Click **Trace a photo** and choose the photo. For a picture that is in the design already, use **Trace this picture** in its panel.
2. Drag the four corners to those of the sticker or the paper. The grid shows how it will be straightened: its lines should follow the words. On a round pole or a bottle, also drag the round points in the middle of the sides along the bend. The arrow keys move the chosen point little by little.
3. Fill in the **Real width**. The height is guessed from the photo, and the guess is less good the more aslant the photo is, so measure the real one if you can.
4. Click **Next**, and set the **Number of colors** that the original has, with its background.
5. Turn off the colors you do not need, such as the paper, and pick clean ones for the others. White and black are made clean by themselves.
6. Move **Compare with the photo** to see whether the shapes are right. If something is rough, click **Edit**. There you can replace the letters with real text, and change the other shapes by hand. Both are described below.
7. Click **Add to the design**.

| Setting | Meaning |
|---|---|
| **Even out the light** | Takes the shadow off white paper. The app turns it on when it sees a drawing on paper. Turn it off if a wide gray area comes out hollow |
| **Smoothness of the lines** | More to the right gives calmer lines with fewer points, but small letters lose their shape |
| **Leave out specks below** | Smaller spots take the color around them |

A drawing of one color is cut along all its lines, and one of several colors only around its outside. Change that at **Lines to cut**. **Download SVG** saves it with its colors, for another program.

The result is only as good as the photo. Come close, hold the phone straight in front of it, and avoid a flash that shines back. Small letters come out a bit rough, so replace those with text. Photos of people or with soft shades are not for this; add them as a picture.

#### Replace letters with text

![An invented sign of which every line is text again, with the five fonts that look most like the selected line](images/trace-words.png)

Traced letters are only shapes. As text they are sharp again, and you can change what they say.

1. Click **Edit** while you trace a photo. For one that is in the design already, select it and click **Edit nodes**.
2. With the **Select** tool, drag a box around all letters of one line.
3. Under **Replace with text**, type what the line says, exactly as in the photo, and click **Find similar fonts**. Chrome and Edge ask whether the app may see the fonts on your computer. If you allow it, those are compared too. They do not leave your computer.
4. The letters are replaced with the font that looks most like them, in the same size, width, place and color. Four other fonts are below it. Click one to see it in the same place.
5. Check the words against the photo, above all phone numbers. The app does not read them, it only draws what you typed.

- Do this for every line. Then click **Add to the design**, or **Save changes**. The shapes and the texts are one group, and each text can be changed like any other.
- A line must be straight. If it is slanted or bent, first make the photo straight, with the round points in the middle of the sides. Words that go around a circle are not for this.
- The app looks at the shape of the letters, so a font that is not on the computer is not found. It then shows the nearest ones. Install the font, or upload it in the **Text** panel, and try again.
- On a sticker of several colors the text is printed and not cut. In a drawing of one color, its letters are cut.

#### Change the shapes by hand

![The letter S of an invented sign with its nodes, one of them selected with its two handles](images/trace-edit.png)

This works as in Illustrator, Figma, or CorelDRAW. Click **Edit** while you trace a photo. For one that is in the design already, select it and click **Edit nodes**. It keeps its place and its size there, and so does everything you do not change.

| Tool | Key | What it does |
|---|---|---|
| **Select** | V | Click a shape, or drag a box around several. Drag them to another place, give them another color, smooth them out, or delete them. The inside of a letter such as O goes along |
| **Nodes** | A | Click a shape to see its nodes. Drag a node, or drag its handles to bend the line. Click the line to add a node |
| **Pen** | P | Draws a new shape: click for a sharp node, drag for a smooth one. Click the first node or press Enter to close it |

With nodes selected:

| Button | What it does |
|---|---|
| **Sharp**, **Smooth** | Makes a corner of a node, or takes the corner away |
| **Smooth out** | Draws a rough line again with fewer nodes. Select the nodes of the rough part, or a whole shape with **Select**. Click it again for more. The corners of a whole shape stay |
| **Make straight** | Makes one straight line between the first and the last node that you selected |
| **Delete nodes** | The line stays about as it was, with fewer nodes |

- Double-click a node to make it smooth, and again to make it sharp.
- Scroll to move the view up, down, left, and right, or hold Space and drag. To zoom, pinch on the trackpad, scroll while you hold Cmd (Ctrl on Windows), or use the buttons at the bottom left.
- Shift adds to what is selected. While you drag, it keeps the direction straight. Dragging with Shift from a shape that is not selected draws a box around others that lie on it.
- The arrow keys move what is selected by 0.1 mm, and with Shift by 1 mm.
- **Undo** works for every step. If you go back and change the colors, all shapes are made again, and Undo brings yours back.
- Two letters that grew together are one shape. Draw a thin shape in the color of the background over the place where they touch.
- After **Save changes**, check the cut lines before you cut.

### Text

Choose a bundled font, upload a TTF or OTF file, or use one from the computer. **Lines to cut** sets what is cut: the letters, the letters and an outline, or only the outline. **Letter width** makes the letters narrower or wider and leaves their height as it is.

### A list of names

For jerseys, or name stickers for a whole class.

1. Make the design for one person, with the font, the letter height and the color you want. A name with a number is two texts: set the longest name first, to see that it is not too wide.
2. Choose the text. For a name and a number, choose both, and anything else that everyone gets.
3. Open **List of names** in the **Object** tab and type one person per line, such as `Budi, 10`. A list copied from Excel or Google Sheets works too. The columns follow the order in the list of objects, and the hint above the box shows it.
4. Click **Make for … people**. Everyone gets the same letter height. A name stays around the middle of the design, and what belongs to one person is a group.

To change something for everyone, click **Undo**, change it, and make them again. The list is still there until you close the app. For a single color of vinyl, keep **Split the design by color** off, because a long list makes the drawing it works from less sharp.

## Material and layout

All of this is in the **Material** tab.

| Label | Meaning |
|---|---|
| **Kind of material** | Blade settings are remembered for each kind |
| **Material size** | Rolls, or sheets from A6 to A2 |
| **Margin** | Empty space between the edge of the material and the design |
| **Origin on the machine ruler** | Where zero is on the ruler of the machine. 9.5 cm unless you moved Origin |
| **Copies** | How many times the whole design is cut |
| **Sticker gap** | Distance between copies |
| **Pack tightly** | Arrange the objects so they use the least material |
| **Fill the sheet** | As many copies as fit |
| **Mirror the whole design** | Needed for heat transfer vinyl, which is cut from the back, and for [transfer paper](#transfer-paper) for light fabric |
| **Weeding box around the design** | A box that makes the waste easier to peel off |

On a sheet, the last 1.5 cm or so may have left the rollers when it is cut, and can shift. The app shades that part. Leave it empty if you can.

After a cut on a roll, **Go on with the rest** moves the start past what was cut.

### What an order costs

Open **Cost and selling price** in the **Material** tab, and fill in what you pay for a metre of the roll (or for a sheet), for the blank shirt, and for work, ink and so on. The app takes the length of material that the cut needs, for every color if the design is split, and works out the cost of one item. With your **Profit** on top, that is the selling price.

- The number of items is **Copies** under **Layout**, times **Items in one design**. That is 1, unless the design itself holds several finished stickers or the names of several people.
- Material is counted over its full width. What you throw away is not included, and neither is what is hidden.
- The price of the material is remembered for each kind of material. All prices stay in your browser and are not in the project file.

## Several colors of heat transfer vinyl

A sheet of heat transfer vinyl has only one color. The app splits a design into one cut per color.

![The color layers: a fox in five colors, with the second layer ready to cut six times](images/color-layers.png)

This was not tested on a shirt yet. Start with a small design and an old piece of cloth.

1. In the **Material** tab choose **Heat transfer vinyl (polyflex)**, turn on **Mirror the whole design**, then **Split the design by color**. Pictures and color SVGs have their colors already. Give text and shapes a color in the **Objects** tab.
2. Check the small picture. When there are too many colors, lower **Number of colors**. Click the crossed circle beside a color that need not be cut, such as white on a white shirt. When two colors come from the same vinyl, click the joining arrows beside one of them and choose the other: they become one layer, which is cut once. **Joined** below that layer shows what is in it, and a click there takes it apart again.
3. Set **Copies** to the number of shirts. Every color is arranged by itself on as little material as possible. What belongs to one shirt stays together, so both eyes of a face can be placed at once.
4. Choose layer 1, load its vinyl, and click **Cut now**. Only the chosen layer is cut. When not all copies fit on the sheet, load the next one and cut again.
5. Choose the next layer, and so on. The app marks what was cut.
6. Press the layers in the order of the list. Layer 1 goes directly on the shirt.

| Label | Meaning |
|---|---|
| **Overlap** | How far a color goes on below the next one. With 1 mm, a layer may be placed 1 mm off without a gap. The outer edge of the design does not change |
| **Alignment frame** | Cuts the same rectangle around every layer. Trim the plastic along it, then line up the corners on the shirt. Good for designs that are hard to align, but it uses more material |

Parts smaller than 1 mm join the color around them. Photos and gradients become a few flat colors. In a picture with a background, areas in the color of the background are left open; turn on **Fill holes** for the picture to cut them too.

## See it on a shirt

Choose **Shirt** at the top. It shows the design on a shirt in its real size, following the folds of the cloth. Nothing can be cut from here, and nothing about the cut changes.

![The design on a black shirt, with the color and width of the shirt on the right](images/shirt.png)

1. Lay your shirt flat, measure it from side to side just below the sleeves, and enter that at **Shirt width**. Sizes S, M, and L differ between brands, so the app cannot know it.
2. Choose **Slim fit** or **Oversize**, and the color of the shirt. An oversize shirt is wider, with dropped shoulders and longer sleeves. It changes only the picture: the size of the print follows from **Shirt width**.
3. Drag the design to its place, or press the arrow keys to move it by 1 mm. With Shift, 1 cm.
4. Click **Save picture of the shirt** for a JPG.

Text and shapes need a color, in the **Objects** tab. With **Split the design by color** on, you see the vinyl colors, and a color that is not cut shows the shirt.

**Front** and **Back** choose the side you see. Each side has its own place for the design, and the size is that of the objects. To print on the back, select the object on the left and click **Move to the back of the shirt**. What you add while the back is shown goes there too. For the same design on both sides, duplicate the object and move the copy.

Both sides are cut together, because they are one design for the machine.

**Use a photo of your own shirt** takes a photo of an empty shirt, seen straight from the front. Drag the three lines to the sides of the shirt just below the sleeves and to the lowest point of the collar. Each side can have its own photo. The photo keeps its own color, and is saved only in your browser and in the project file.

**Turn in 3D** shows a shirt that you can turn. Drag the shirt to turn it, or click **From the front**, **From the side**, or **From behind**. Drag the design to move it. The print has its real size on the cloth, but the cut of the shirt is an example, so yours can look different. The picture without 3D has the same cut, slim or oversize. Photos of your own shirt cannot be turned.

With **Light from a window**, the shirt is in front of a wall with sunlight on it. **Save turning video** makes an MP4 of one full turn: 8 seconds, 1080 × 1350 pixels, about 6 MB and without sound. The end fits the beginning, so it can be played in a loop. It takes a few seconds, or minutes on a computer without a graphics card.

The 3D shirt was made by Tabbuso and is licensed under CC BY 4.0. When you share a picture or a video of the built-in shirt, add a line such as "3D shirt by Tabbuso, CC BY 4.0".

Colors on the screen are not exactly those of the shirt and the vinyl.

## Print and cut

Choose a sheet size first, then turn on **Print first, then cut along the print**. The app adds three + marks: right front, left front, and right back.

Pictures are printed as they are. Give text and shapes a color in the **Objects** tab. **Bleed** prints color slightly past the cut line, so a small error leaves no white edge.

### With a printer

This was not tested with a real printer yet. Start with one sheet.

1. Click **Print sheet**. In the print dialog choose scale 100%, not "fit to page", and the same paper size.
2. Load the sheet so that it lies as it does on the screen. It need not be perfectly straight.
3. Move the blade exactly above the + at the right front, then click **Record mark 1**. Use the smallest step at the end.
4. Click **Go to mark 2**, correct the last bit with the arrows, and record it. Do the same for mark 3.
5. Check the reported size and tilt. The size should be close to 100%.
6. Click **Trace border** to check, then **Cut now**.

### Aim with a laser

Some machines have a laser beside the blade. Its red dot is easier to put on a mark than the tip of the blade. The app only has to know how far the two are apart. Measure that once, at **Laser dot** in the **Machine** tab:

1. Load scrap material with the blade in the holder. Move the blade over it, at least 1 cm from the corner, and click **Cut a small +**. It is cut exactly where the blade is.
2. Turn on the laser. On a Jinka Pro 721, press Setup until the Laser menu, then V+. It stays on when you leave the menu. V- turns it off. Do not look straight into it.
3. Move until the red dot is exactly in the middle of the +, with the smallest step at the end. Click **Save laser position**.

From then on **Aim at the marks with the red dot** is on: put the dot on each mark instead of the blade, and the app adds the distance by itself. **Trace border** still follows the blade, so watch its tip there. Measure again after the blade was taken out of the holder. The machine does not look for the marks by itself.

### Check how well you aim

The tip of the blade hangs a little above the sheet, so where it seems to be depends on where you look from. To see how far you are off, aim at a + on the sheet as you always do and click **Cut a small +** in the **Machine** tab. When the cut lies on the +, your aim is right. Then aim at all three marks from that same place.

### With a pen instead of a printer

1. Put a pen in the blade holder, and the right front corner of the sheet exactly at the start of the cut.
2. Click **Draw with pen**. It draws the marks, the design, and dashes where it will cut.
3. Wait until the machine stops, then change the pen for the blade.

If the sheet was **not** moved, one mark is enough:

4. Click **Go to mark 1**. Put the tip of the blade exactly in the middle of the +. The blade and the pen never sit in quite the same place, and this corrects for it.
5. Click **Record mark 1**, then **Sheet was not moved**.
6. Check with **Trace border**, then cut.

If you took the sheet out, record all three marks as in the steps for a printer.

### Use the rest of a sheet

1. After the cut, click **Use the rest of this sheet**. It hides what was cut and remembers that the marks are already there.
2. Add new objects and click **Pack tightly** in the **Material** tab, or drag them to an empty place yourself. Packing keeps away from everything that is hidden. **Fill the sheet** does the same with as many copies as fit, and each copy becomes an object of its own. The app warns when the weeding box would run over something hidden.
3. Draw or print them, then cut. With the pen, record the marks before drawing, so the new drawing follows the old marks.

Take care with a printer: stickers that are already cut can come off inside it.

## Transfer paper

Print a design on transfer paper, cut it out, and press it on a shirt. There are two kinds of this paper, and they work the other way round. The package says which one you have.

| | Light fabric | Dark fabric |
|---|---|---|
| Pressed | Face down | Face up |
| Mirrored | Yes | No |
| White in the design | Becomes the color of the shirt, because the paper is nearly clear | Stays white |

1. In the **Material** tab choose the sheet size, and **Transfer paper, light fabric** or **Transfer paper, dark fabric** as the **Kind of material**. Each remembers its own blade settings and price.
2. When the design lies the wrong way round, the app says so above **Cut now**. Click **Mirror the design** or **Do not mirror**.
3. Look at it under **Shirt**. For light fabric, the colors mix with the color of the shirt, also on a photo of your own shirt and in 3D. The app warns when the shirt is too dark for it.
4. Print and cut it as in [Print and cut](#print-and-cut). Or click **Print without cutting**, and cut it out with scissors. Cut close to the design: what stays on the paper goes on the shirt.
5. Press it with the heat and the time that the package gives.

Do not turn on **Flip Horizontal** for the printer. The design would be turned around twice, and the marks would no longer match the cut lines.

This was not tested on a shirt or on the machine yet. Start with a small design and an old piece of cloth.

## Cards

For ID cards, blank e-money cards, and anything else of that size. The card itself is only printed, so the machine is not needed. For a card that does not take ink, [make a sticker](#stickers-for-cards), which the machine cuts.

1. Click **Card** at the top. The design that you cut stays as it is: click **Material** to go back to it. Both are kept, and each has its own undo. **New**, **Card to print** starts another card.
2. Add pictures, text, and shapes, and drag them where you want them. The dashed line is the safe line, 3 mm from the edge: keep text inside it. Objects snap to that line, to the edges, and to the middle.
3. For a background, choose a picture or a box and click **Cover the card**. It then goes 2 mm past every edge, so no white line is left when the card lies a little off. What goes past the card looks faded.
4. In the **Print** tab, choose **Landscape** or **Portrait**, and turn on **Has a back** for a second side. **Front** and **Back** at the top switch between them. A new card is 85.6 × 54 mm, the size of ID cards and bank cards.
5. Click **Print card**, or **Print the front** and **Print the back**. In the print dialog choose scale 100%, margins **None**, and a paper size equal to the card.

A picture on a card fills a frame. Any photo works, also one with a busy background. **Enlarge the picture** and the two sliders below it choose which part you see, **Frame** makes the frame a box or an oval, and **Replace picture** keeps the place and the size.

When you change a text, the side that it is aligned to stays where it is: left, center, or right.

### Fill cards from a table

You make the layout once. One row of the table becomes one card.

1. In the **Data** tab, click **Paste table** after copying your rows from Excel or Google Sheets, or click **Open CSV**. If the first row has the names of the columns, it becomes the heading. You can also type: **Add row**, and Enter goes on to the next row.
2. Under **Not on the card yet**, click a column to put it on the card. In any text you can also write the name of a column between braces, such as `ID {number}`. `{no}` counts the cards: 001, 002, and so on.
3. Click **Choose photos** and select all photos at once. A photo goes to the person whose name is its file name, such as `Budi Santoso.jpg`, or to the row that has the file name in a column called photo. The app does not guess: photos without a match are listed, and you choose the person.
4. Go through the cards with the arrows below the card. A change to the layout is for all cards. **Enlarge the picture** and the sliders below it are for the photo of that one person.
5. **Cards that need a look** lists what is missing or does not fit. Click a name to open that card. A photo that is missing stays empty.
6. At **Cards to print**, choose the one shown, all, or from one number to another. Then print. With a back, print the fronts first, turn the cards over, and print the backs. Try this with two cards first: the order in which they come out depends on the printer.

Long names are made smaller to stay inside the safe line, down to 60%. If that is not enough, the card is listed. To set the width yourself, turn off **Shrink it to stay within the safe line** and fill in **Maximum width**.

For a QR code, click **Add shape**, **QR code**. It can hold a column too, such as `{number}`. Read one printed card with your phone before you print them all.

A table can have up to 200 cards. Pasting a longer list again only adds the new rows. The names and photos stay in your browser, and go into the `.annasik` file when you save it, so be careful whom you send that file to.

### Stickers for cards

For cards that do not take ink, such as an ordinary e-money card. The cards are printed on A4 sticker paper, and the machine cuts around them. Only the edge of each sticker is cut, never what is on the card.

![An A4 sheet of card stickers with three marks, fronts and backs, ready to print](images/card-stickers.png)

1. Make the card as above. In the **Print** tab, choose **Sticker for a card** at **What is printed**. The screen now shows the A4 sheet. To change the card, go back to the **Objects** or **Data** tab.
2. Choose the **Cards to print**, and fill in **Copies of each card** if you want several of the same. Nine stickers of the size of a bank card fit on one sheet. The front and the back are stickers of their own.
3. When there are more, the app divides them over sheets. Choose one at **A4 sheet**.
4. Click **Print sheet**, and choose scale 100%. Then load the sheet, record its three marks, and click **Cut now**, as in [Print and cut](#print-and-cut). **Draw with pen** works too.
5. When the machine is done, click **Open sheet 2**. Print it, load it, and record its own marks. The app never goes on to the next sheet by itself.

**Smaller than the card** is how far the sticker stays inside the edge of the card on every side, 0.5 mm unless you change it. **Bleed** is how far the print goes past the cut line. The blade settings are those of **Printed stickers** in the **Machine** tab, and other materials keep theirs.

A sticker makes the card thicker. That is fine for cards that are held against a reader, but not for machines that take the card in. Do not cover the number of the card. One e-money card was tried with a plain sticker: 0.5 mm looked neat, and the card still read. Cards differ, so try one of yours first.

### Get the print in the right place

No printer tray and card are exactly alike, so check it once:

1. Click **Print test card** in the **Print** tab. Print it on plain paper first, then on one card.
2. Read the scales at the edges of the real card. 1 mm at the left edge means: move 1 mm to the right. 1 mm at the right edge means: move 1 mm to the left. Top and bottom work the same way.
3. Fill that in at **Move right** and **Move down**. A minus moves to the left or up. The app remembers it for every card.

If your printer wants the card upright, turn on **Turn 90° on the paper**. If the print dialog does not offer the size of the card or the card tray, save the card as a PDF there and print that from the app of your printer. Printing on real cards with an Epson L8050 has not been tested yet.

## Blade, speed, and size

These are in the **Machine** tab.

| Label | Meaning | Default |
|---|---|---|
| **Blade offset** | Distance from the tip of the blade to its axis. Adjust it when corners come out round or with a tail | 0.25 mm |
| **Overcut** | How far the cut goes on past its start, so that shapes close | 1 mm |
| **Cut twice** | Goes over every line two times, for material that one cut does not go through. Try it with **Test letter F** first, so the backing is not cut too | Off |
| **Speed on the panel**, **Force on the panel** | Your note of what the panel of the machine says. Not sent | 57 mm/s |
| **Time for one side of 15 cm** | The number on the panel is not the real speed. Time one side of **Test box 15 cm** with a stopwatch. The app uses it to estimate the time and to pace the sending, so measure again when you change the speed on the panel | 1.5 s |
| **Panel display not readable?** | How often to press the buttons of the panel to get to these numbers without reading it | |
| **Set speed and force from here**, in **Machine settings** | Send speed and force from the app. The Jinka Pro 721 ignores them, so set them on its panel | |

For a pen, set offset and overcut to 0. Drawing a sheet with **Draw with pen** does this by itself.

To check the size, click **Test box 15 cm**, measure the box with a ruler, and fill in the result at **Size calibration** in the same tab.

## Files and shortcuts

| File | Use |
|---|---|
| `.annasik` | The whole project or card, with pictures and fonts. Machine and printer settings are not in it |
| `.plt` | The HPGL commands, with **Download .plt**, for another program |
| `.svg` | The cut lines of a picture, or a traced photo with its colors |

The last design is also saved in the browser by itself.

| Key (Ctrl on Windows and Linux) | Action |
|---|---|
| Cmd + Z, Cmd + Shift + Z | Undo, redo |
| Cmd + D | Duplicate |
| Cmd + G, Cmd + Shift + G | Group, ungroup |
| Cmd + A | Select everything |
| Arrows, Shift + arrows | Move the objects by 1 mm, 10 mm. Never moves the blade |
| Delete | Delete the objects |

## Troubleshooting

| Problem | What to do |
|---|---|
| The machine is not in the list | Use Chrome or Edge, and open the app from `localhost` or HTTPS. Check the cable, and close other programs that use the machine |
| **Cut now** is disabled | Read the message above it. Usually the machine is not connected, the design does not fit, or marks have to be recorded |
| The cut is shifted along the print | The marks were recorded with the blade beside the +. Click **Record again** and place the tip exactly in the middle |
| "Not on this sheet yet" | That object will be cut, but was not printed or drawn. Print or draw it first. Hide what is already cut with the eye icon |
| "The design has changed since the last print" | Print again, or undo the change |
| Sizes are off by the same percentage | Calibrate with **Test box 15 cm** |
| Corners are round or have a tail | Adjust **Blade offset** |
| Shapes do not close | Increase **Overcut** |
| The material shifts near the end of a sheet | It has left the rollers. Keep the last 1.5 cm empty |
| The position is wrong after stopping | Reset the machine, then connect again |
