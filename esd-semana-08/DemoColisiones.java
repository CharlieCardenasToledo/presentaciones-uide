/*
 * Demo en vivo de la clase de la semana 8: que pasa cuando el hashCode es malo.
 *
 * Compilar y ejecutar:  javac DemoColisiones.java  &&  java DemoColisiones
 * Tarda unos 20 segundos.
 *
 * Se guardan N numeros de telefono como claves y se buscan 2000 de ellos con tres hashCode distintos:
 *   bueno      el de String (reparte bien)
 *   constante  siempre 42: todas las claves caen en la misma cubeta
 * en dos tablas:
 *   cadenas    una tabla hash con encadenamiento simple, como la de la PE-2.3
 *   HashMap    java.util.HashMap, que desde Java 8 convierte en arbol una cadena de mas de 8 nodos
 *              (solo ordena bien el arbol si la clave es Comparable)
 */
import java.util.HashMap;
import java.util.Random;

class DemoColisiones {
    static final int BUSQUEDAS = 2000;

    // Numero con hashCode bueno (el de String).
    record Bueno(String n) {}

    // Numero con hashCode constante y comparable: HashMap puede ordenar el arbol.
    record ConstanteComparable(String n) implements Comparable<ConstanteComparable> {
        @Override public int hashCode() { return 42; }
        @Override public boolean equals(Object o) { return o instanceof ConstanteComparable c && c.n.equals(n); }
        @Override public int compareTo(ConstanteComparable o) { return n.compareTo(o.n); }
    }

    // Numero con hashCode constante y NO comparable: el arbol no sabe por donde bajar.
    record Constante(String n) {
        @Override public int hashCode() { return 42; }
        @Override public boolean equals(Object o) { return o instanceof Constante c && c.n.equals(n); }
    }

    // Tabla con encadenamiento, sin arbol (la idea de la PE-2.3, resumida).
    static class Cadenas<K> {
        static class Nodo<K> { K k; Nodo<K> sig; Nodo(K k, Nodo<K> s) { this.k = k; this.sig = s; } }
        @SuppressWarnings("unchecked") Nodo<K>[] t = new Nodo[16];
        int n;
        int i(K k, int m) { return Math.floorMod(k.hashCode(), m); }
        boolean contiene(K k) {
            for (Nodo<K> x = t[i(k, t.length)]; x != null; x = x.sig) if (x.k.equals(k)) return true;
            return false;
        }
        void poner(K k) {
            if (contiene(k)) return;
            int j = i(k, t.length);
            t[j] = new Nodo<>(k, t[j]);
            if (++n > 0.75 * t.length) {
                @SuppressWarnings("unchecked") Nodo<K>[] nt = new Nodo[t.length * 2];
                for (Nodo<K> x : t) for (; x != null; x = x.sig) { int q = i(x.k, nt.length); nt[q] = new Nodo<>(x.k, nt[q]); }
                t = nt;
            }
        }
    }

    interface Fabrica<K> { K de(String s); }

    public static void main(String[] args) {
        int[] tamanos = {1000, 4000, 16000};
        System.out.printf("Java %s. Tiempo de %d busquedas, en milisegundos.%n%n", System.getProperty("java.version"), BUSQUEDAS);
        System.out.printf("%-8s %-34s %10s %10s%n", "N", "hashCode", "cadenas", "HashMap");
        for (int n : tamanos) {
            String[] nums = numeros(n);
            fila(n, "bueno (String)", nums, Bueno::new);
            fila(n, "constante, clave Comparable", nums, ConstanteComparable::new);
            fila(n, "constante, clave no Comparable", nums, Constante::new);
            System.out.println();
        }
    }

    static <K> void fila(int n, String nombre, String[] nums, Fabrica<K> f) {
        Cadenas<K> c = new Cadenas<>();
        HashMap<K, Boolean> h = new HashMap<>();
        for (String s : nums) { K k = f.de(s); c.poner(k); h.put(k, true); }
        Random r = new Random(7);
        @SuppressWarnings("unchecked") K[] q = (K[]) new Object[BUSQUEDAS];
        for (int i = 0; i < BUSQUEDAS; i++) q[i] = f.de(nums[r.nextInt(nums.length)]);
        double tc = medir(() -> { int a = 0; for (K k : q) if (c.contiene(k)) a++; return a; });
        double th = medir(() -> { int a = 0; for (K k : q) if (h.containsKey(k)) a++; return a; });
        System.out.printf("%-8d %-34s %10.2f %10.2f%n", n, nombre, tc, th);
    }

    interface Tarea { int correr(); }

    // Mediana de 5 corridas despues de 3 de calentamiento.
    static double medir(Tarea t) {
        for (int i = 0; i < 3; i++) t.correr();
        double[] v = new double[5];
        for (int i = 0; i < 5; i++) { long a = System.nanoTime(); t.correr(); v[i] = (System.nanoTime() - a) / 1e6; }
        java.util.Arrays.sort(v);
        return v[2];
    }

    static String[] numeros(int n) {
        Random r = new Random(2026);
        java.util.LinkedHashSet<String> s = new java.util.LinkedHashSet<>();
        while (s.size() < n) s.add("09" + (10000000 + r.nextInt(90000000)));
        return s.toArray(new String[0]);
    }
}
