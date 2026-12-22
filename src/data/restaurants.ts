import type { Restaurant } from '../services/finder';

// PROTOTYPE DATA. Copied once from each restaurant's official allergen table and
// not yet checked by a second person. Set `verified` to true only after someone
// has compared every item with the official source.
//
// Letters: m milk, e egg, p peanut, t tree nuts, w wheat, s soy, x sesame, f fish.
// `covers` lists what the official table reports. Anything missing from it is
// unknown, never "free from".
export const RESTAURANTS: Restaurant[] = [
  {
    name: 'Chick-fil-A',
    source: 'https://www.chick-fil-a.com/nutrition-allergens',
    copiedOn: 'December 21, 2026',
    verified: false,
    covers: 'meptwsxf',
    note: 'Food only. Drinks, sauces, dressings and toppings are not included, and they can add allergens.',
    peanutOil: true,
    menu: {'Entrées':['Chicken Sandwich|meswx','Deluxe Sandwich|meswx','Spicy Chicken Sandwich|meswx','Spicy Deluxe Sandwich|meswx','Grilled Chicken Sandwich|ew','Grilled Chicken Club Sandwich|mew','Nuggets|mew','Grilled Nuggets|','Chick-n-Strips|mew','Cool Wrap|meswx'],
      'Salads':['Cobb Salad|mew','Spicy Southwest Salad|mes','Market Salad|mt'],
      'Sides':['Waffle Potato Fries|','Fruit Cup|','Mac & Cheese|mesw','Chicken Noodle Soup|mesw','Chicken Tortilla Soup|mesw','Kale Crunch Side|t','Berry Parfait|mt','Side Salad|mew','Waffle Potato Chips, original|','Waffle Potato Chips, Chick-fil-A Sauce flavor|','Buddy Fruits Apple Sauce|'],
      'Breakfast':['Chick-n-Minis|mesw','Hash Brown Scramble Burrito|mesw','Hash Brown Scramble Bowl|mesw','Hash Browns|','Breakfast Breads|msw','Chicken Biscuit|mesw','Spicy Chicken Biscuit|mesw','Sausage, Egg & Cheese Muffin|mesw','Bacon, Egg & Cheese Muffin|mesw','Chicken, Egg & Cheese Muffin|mesw','Sausage, Egg & Cheese Biscuit|mesw','Bacon, Egg & Cheese Biscuit|mesw','Chicken, Egg & Cheese Biscuit|mesw','Egg White Grill|mesw'],
      "Kid's meals (entrée only)":["Nuggets Kid's Meal|mew","Chick-n-Strips Kid's Meal|mew","Grilled Nuggets Kid's Meal|","Mac & Cheese Kid's Meal|mesw"],
      'Treats':['Frosted Lemonade|m','Pineapple Dragonfruit Frosted Lemonade|m','Frosted Sodas|m','Dr Pepper Float|m','Frosted Coffee|m','Caramel Frosted Coffee|m','Mocha Frosted Coffee|m','Vanilla Frosted Coffee|m','Chocolate Chunk Cookie|mesw','Chocolate Fudge Brownie|mesw']},
  },
];
